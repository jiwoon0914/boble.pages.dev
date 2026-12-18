// 보블 서버 (Cloudflare Worker) — 입점형 쇼핑몰(오픈마켓)
// - 손님: 상품·소식 보기, 주문하기, 주문 조회·구매확정
// - 판매자: 입점 신청 → 관리자 승인 → 자기 상품 올리기, 주문 발송 처리, 정산 내역 보기
// - 관리자(ADMIN_KEY 비밀번호): 판매자 승인·정지, 수수료율, 모든 상품·주문, 정산 완료 처리, 소식 글
// 데이터는 D1(DB), 사진은 KV(BOBLE)에 저장한다. 그 밖의 주소는 dist/ 의 앱 화면을 보낸다.

import { PRODUCTS as SEED, SIZES as SEED_SIZES, PAYS } from '../src/data.js';

const CATS = ['상의', '아우터', '바지', '셔츠', '니트', '신발', '가방', '모자', '후드'];
const COLORS = ['블랙', '크림', '네이비', '차콜', '베이지', '그레이', '화이트', '카키', '브라운', '블루'];
const SIZES = ['FREE', 'S', 'M', 'L', 'XL', 'XXL'];
const POST_KINDS = ['공지', '코디', '이벤트'];
const IMG_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMG = 3 * 1024 * 1024;
const IMG_PATH = /^\/api\/img\/[0-9a-f-]{36}$/;
const UUID = /^[0-9a-f-]{36}$/;
const DAY = 86400000;
const AUTO_CONFIRM = 7 * DAY; // 발송 후 7일이 지나면 구매확정으로 보고 정산 대상에 넣는다
const SESSION = 30 * DAY;

class Fail extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}
const no = (status, code) => { throw new Fail(status, code); };

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const str = (v, max) => String(v ?? '').trim().slice(0, max);
const int = (v) => Math.max(0, Math.min(100_000_000, Math.round(Number(v) || 0)));
const pick = (arr, allowed, max) => (Array.isArray(arr) ? [...new Set(arr.map(String))].filter((x) => allowed.includes(x)).slice(0, max) : []);
const img = (v) => (IMG_PATH.test(String(v || '')) ? String(v) : '');
const digits = (v) => String(v ?? '').replace(/[^0-9]/g, '');
const rateOf = (v) => {
  if (v === null || v === '' || v === undefined) return null;
  const n = Math.round(Number(v) * 10) / 10;
  return Number.isFinite(n) && n >= 0 && n <= 50 ? n : null;
};

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

async function sameKey(given, expected) {
  const [a, b] = await Promise.all([given, expected].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))));
  return crypto.subtle.timingSafeEqual(a, b);
}

// 판매자 비밀번호는 PBKDF2로 바꿔서 저장한다 (원래 비밀번호는 저장하지 않음)
const ITER = 100000;
async function pbkdf2(pw, salt, iter) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
}
async function hashPw(pw) {
  const salt = rand(16);
  return `pbkdf2$${ITER}$${b64(salt)}$${b64(await pbkdf2(pw, salt, ITER))}`;
}
async function checkPw(pw, stored) {
  const [alg, iter, salt, hash] = String(stored).split('$');
  if (alg !== 'pbkdf2') return false;
  const got = await pbkdf2(pw, unb64(salt), Number(iter));
  const want = unb64(hash);
  return got.byteLength === want.byteLength && crypto.subtle.timingSafeEqual(got, want);
}

// ---------- DB 준비 (처음 요청 때 표를 만든다) ----------
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS sellers (id TEXT PRIMARY KEY, login TEXT UNIQUE NOT NULL, pw TEXT NOT NULL, shop TEXT NOT NULL, owner TEXT NOT NULL, phone TEXT NOT NULL, bizno TEXT NOT NULL DEFAULT '', bank TEXT NOT NULL DEFAULT '', intro TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', rate REAL, fails INTEGER NOT NULL DEFAULT 0, lock_until INTEGER NOT NULL DEFAULT 0, ip TEXT, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, seller_id TEXT NOT NULL, expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL DEFAULT '', data TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS posts (id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, no TEXT NOT NULL, lookup TEXT NOT NULL, buyer TEXT NOT NULL, pay TEXT NOT NULL, total INTEGER NOT NULL, ip TEXT, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS lines (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL, seller_id TEXT NOT NULL, pid TEXT NOT NULL, name TEXT NOT NULL, color TEXT NOT NULL, size TEXT NOT NULL, qty INTEGER NOT NULL, price INTEGER NOT NULL, rate REAL NOT NULL, status TEXT NOT NULL DEFAULT 'new', courier TEXT NOT NULL DEFAULT '', tracking TEXT NOT NULL DEFAULT '', settled_at INTEGER, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS lines_seller ON lines(seller_id, status)`,
  `CREATE INDEX IF NOT EXISTS lines_order ON lines(order_id)`,
  `CREATE INDEX IF NOT EXISTS orders_ip ON orders(ip, created_at)`,
  `CREATE INDEX IF NOT EXISTS products_seller ON products(seller_id)`,
];

let ready = null;
function ensure(env) {
  if (!env.DB) no(503, 'no_database');
  ready ||= setup(env).catch((e) => { ready = null; throw e; });
  return ready;
}
async function setup(env) {
  await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)));
  // 예전 버전(KV)에 올렸던 상품·글을 한 번만 옮겨 온다
  const done = await env.DB.prepare(`SELECT v FROM settings WHERE k = 'migrated_kv'`).first();
  if (done || !env.BOBLE) return;
  const stmts = [];
  for (const kind of ['products', 'posts']) {
    const old = (await env.BOBLE.get(kind, 'json')) || [];
    for (const x of old) {
      if (!x || !x.id) continue;
      const { id, createdAt, ...data } = x;
      stmts.push(kind === 'products'
        ? env.DB.prepare(`INSERT OR IGNORE INTO products (id, seller_id, data, created_at) VALUES (?, '', ?, ?)`).bind(String(id), JSON.stringify(data), +createdAt || Date.now())
        : env.DB.prepare(`INSERT OR IGNORE INTO posts (id, data, created_at) VALUES (?, ?, ?)`).bind(String(id), JSON.stringify(data), +createdAt || Date.now()));
    }
  }
  stmts.push(env.DB.prepare(`INSERT OR REPLACE INTO settings (k, v) VALUES ('migrated_kv', '1')`));
  await env.DB.batch(stmts);
}

async function globalRate(env) {
  const r = await env.DB.prepare(`SELECT v FROM settings WHERE k = 'rate'`).first();
  return (r && rateOf(r.v)) ?? 0; // 처음 수수료는 0%
}

// ---------- 입력 정리 ----------
function cleanProduct(b) {
  const name = str(b.name, 40), price = int(b.price);
  const colors = pick(b.colors, COLORS, 10), sizes = pick(b.sizes, SIZES, 8);
  if (!name || !price || !colors.length || !sizes.length) return null;
  return {
    name, price, orig: Math.max(int(b.orig), price), colors, sizes,
    cat: CATS.includes(b.cat) ? b.cat : '상의', desc: str(b.desc, 1000), img: img(b.img),
  };
}
function cleanPost(b) {
  const title = str(b.title, 60), body = str(b.body, 3000);
  if (!title || !body) return null;
  return { kind: POST_KINDS.includes(b.kind) ? b.kind : '공지', title, body, img: img(b.img) };
}

const mine = (s) => ({
  id: s.id, login: s.login, shop: s.shop, owner: s.owner, phone: s.phone, bizno: s.bizno, bank: s.bank,
  intro: s.intro, status: s.status, rate: s.rate, createdAt: s.created_at,
});
const productOut = (r) => ({
  ...JSON.parse(r.data), id: r.id, sellerId: r.seller_id, shop: r.seller_id ? r.shop || '' : '보블',
  createdAt: r.created_at, hidden: r.seller_id ? r.status !== 'active' : false,
});

// ---------- 누구인지 확인 ----------
async function who(req, env) {
  const key = req.headers.get('x-boble-key');
  if (key && env.ADMIN_KEY && (await sameKey(key, env.ADMIN_KEY))) return { role: 'admin' };
  const m = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('authorization') || '');
  if (!m) return null;
  const s = await env.DB.prepare(
    `SELECT s.* FROM sessions x JOIN sellers s ON s.id = x.seller_id WHERE x.token = ? AND x.expires > ?`,
  ).bind(await sha(m[1]), Date.now()).first();
  return s ? { role: 'seller', seller: s } : null;
}
const needUser = (u) => u || no(401, 'unauthorized');
const needAdmin = (u) => (needUser(u).role === 'admin' ? u : no(403, 'forbidden'));
const needWriter = (u) => {
  needUser(u);
  if (u.role === 'seller' && u.seller.status !== 'active') no(403, 'not_active');
  return u;
};

async function body(req) {
  try { return (await req.json()) || {}; } catch { return no(400, 'bad_json'); }
}

const ipOf = (req) => sha('ip:' + (req.headers.get('cf-connecting-ip') || ''));

// ---------- 주문 ----------
function kstNo() {
  const d = new Date(Date.now() + 9 * 3600000);
  const p2 = (n) => String(n).padStart(2, '0');
  const r = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
  return `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}-${r}`;
}

async function createOrder(req, env) {
  const DB = env.DB;
  const b = await body(req);
  const buyer = { name: str(b.buyer?.name, 30), phone: digits(b.buyer?.phone).slice(0, 13), addr: str(b.buyer?.addr, 200) };
  if (!buyer.name || buyer.phone.length < 9 || !buyer.addr) no(400, 'invalid_buyer');
  const pay = PAYS.includes(b.pay) ? b.pay : PAYS[0];
  const items = Array.isArray(b.items) ? b.items.slice(0, 30) : [];
  if (!items.length) no(400, 'empty');

  const ip = await ipOf(req);
  const recent = await DB.prepare(`SELECT COUNT(*) AS n FROM orders WHERE ip = ? AND created_at > ?`).bind(ip, Date.now() - 600000).first();
  if (recent.n >= 10) no(429, 'too_many');

  const ids = [...new Set(items.map((it) => String(it?.pid || '').replace(/^d_/, '')).filter((id) => UUID.test(id)))];
  const rows = ids.length
    ? (await DB.prepare(
      `SELECT p.id, p.seller_id, p.data, s.rate, s.status FROM products p LEFT JOIN sellers s ON s.id = p.seller_id WHERE p.id IN (${ids.map(() => '?').join(',')})`,
    ).bind(...ids).all()).results
    : [];
  const found = new Map(rows.map((r) => [r.id, r]));
  const base = await globalRate(env);

  const lines = items.map((it) => {
    const raw = String(it?.pid || '');
    const qty = Math.round(Number(it?.qty));
    if (!(qty >= 1 && qty <= 9)) no(400, 'invalid_item');
    let p, sellerId = '', rate = 0;
    const seed = SEED.find((x) => String(x.id) === raw);
    if (seed) p = { ...seed, sizes: SEED_SIZES };
    else {
      const r = found.get(raw.replace(/^d_/, ''));
      if (!r || (r.seller_id && r.status !== 'active')) no(400, 'sold_out');
      p = JSON.parse(r.data);
      sellerId = r.seller_id;
      rate = sellerId ? (r.rate ?? base) : 0; // 보블 직영 상품은 수수료 없음
    }
    const color = String(it.color || ''), size = String(it.size || '');
    if (!p.colors.includes(color) || !p.sizes.includes(size)) no(400, 'invalid_item');
    return { pid: raw, sellerId, name: p.name, color, size, qty, price: p.price, rate };
  });

  const total = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const id = crypto.randomUUID(), number = kstNo(), key = hex(rand(16)), now = Date.now();
  await DB.batch([
    DB.prepare(`INSERT INTO orders (id, no, lookup, buyer, pay, total, ip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, number, await sha(key), JSON.stringify(buyer), pay, total, ip, now),
    ...lines.map((l) => DB.prepare(
      `INSERT INTO lines (order_id, seller_id, pid, name, color, size, qty, price, rate, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(id, l.sellerId, l.pid, l.name, l.color, l.size, l.qty, l.price, l.rate, now)),
  ]);
  return json({ id, no: number, key, total, createdAt: now }, 201);
}

async function buyerOrder(env, id, key) {
  if (!UUID.test(id) || !/^[0-9a-f]{32}$/.test(key)) no(404, 'not_found');
  const o = await env.DB.prepare(`SELECT * FROM orders WHERE id = ?`).bind(id).first();
  if (!o || !(await sameKey(await sha(key), o.lookup))) no(404, 'not_found');
  return o;
}

const LINE_SELECT = `SELECT l.*, o.no, o.buyer, o.pay, o.created_at AS ordered_at, COALESCE(s.shop, '') AS shop FROM lines l JOIN orders o ON o.id = l.order_id LEFT JOIN sellers s ON s.id = l.seller_id`;
const lineOut = (r, withBuyer) => ({
  id: r.id, orderId: r.order_id, no: r.no, orderedAt: r.ordered_at, sellerId: r.seller_id, shop: r.seller_id ? r.shop : '보블',
  pid: r.pid, name: r.name, color: r.color, size: r.size, qty: r.qty, price: r.price, rate: r.rate,
  fee: Math.round((r.price * r.qty * r.rate) / 100), status: r.status, courier: r.courier, tracking: r.tracking,
  settledAt: r.settled_at, updatedAt: r.updated_at,
  ...(withBuyer ? { buyer: JSON.parse(r.buyer), pay: r.pay } : {}),
});

// ---------- 정산 ----------
// open: 발송 전 · shipping: 배송 중(구매확정 전) · due: 정산할 돈 · paid: 정산 끝 · cancel: 취소
async function settleSummary(env, sellerId) {
  const cut = Date.now() - AUTO_CONFIRM;
  const sql = `
    SELECT seller_id,
      CASE WHEN settled_at IS NOT NULL THEN 'paid'
           WHEN status = 'done' OR (status = 'shipped' AND updated_at < ?1) THEN 'due'
           WHEN status = 'shipped' THEN 'shipping'
           WHEN status = 'new' THEN 'open'
           ELSE 'cancel' END AS bucket,
      COUNT(*) AS n, SUM(price * qty) AS gross, SUM(CAST(ROUND(price * qty * rate / 100.0) AS INTEGER)) AS fee
    FROM lines ${sellerId === undefined ? '' : 'WHERE seller_id = ?2'} GROUP BY seller_id, bucket`;
  const q = env.DB.prepare(sql);
  const { results } = await (sellerId === undefined ? q.bind(cut) : q.bind(cut, sellerId)).all();
  const out = {};
  for (const r of results) {
    const s = (out[r.seller_id] ||= { sellerId: r.seller_id });
    s[r.bucket] = { n: r.n, gross: r.gross || 0, fee: r.fee || 0, payout: (r.gross || 0) - (r.fee || 0) };
  }
  return out;
}

// ---------- 라우터 ----------
async function api(req, env, url) {
  const [, a, b, c] = url.pathname.split('/').filter(Boolean); // ['api', a, b, c]
  const m = req.method;

  if (a === 'health' && m === 'GET') return json({ ok: true, sell: !!env.ADMIN_KEY, market: !!env.DB, v: 2 });

  if (a === 'img' && b && m === 'GET') {
    if (!UUID.test(b)) no(404, 'not_found');
    const { value, metadata } = await env.BOBLE.getWithMetadata('img:' + b, 'arrayBuffer');
    if (!value) no(404, 'not_found');
    return new Response(value, {
      headers: { 'content-type': metadata?.type || 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable' },
    });
  }

  await ensure(env);
  const DB = env.DB;

  // ----- 누구나 -----
  if (a === 'products' && !b && m === 'GET') {
    const { results } = await DB.prepare(
      `SELECT p.*, s.shop, s.status FROM products p LEFT JOIN sellers s ON s.id = p.seller_id WHERE p.seller_id = '' OR s.status = 'active' ORDER BY p.created_at DESC LIMIT 2000`,
    ).all();
    return json(results.map(productOut));
  }
  if (a === 'posts' && !b && m === 'GET') {
    const { results } = await DB.prepare(`SELECT * FROM posts ORDER BY created_at DESC LIMIT 200`).all();
    return json(results.map((r) => ({ ...JSON.parse(r.data), id: r.id, createdAt: r.created_at })));
  }
  if (a === 'shops' && m === 'GET') {
    const { results } = await DB.prepare(`SELECT id, shop, intro FROM sellers WHERE status = 'active' ORDER BY created_at`).all();
    return json(results);
  }
  if (a === 'orders' && !b && m === 'POST') return createOrder(req, env);
  if (a === 'orders' && b && !c && m === 'GET') {
    const o = await buyerOrder(env, b, url.searchParams.get('k') || '');
    const { results } = await DB.prepare(`${LINE_SELECT} WHERE l.order_id = ? ORDER BY l.id`).bind(o.id).all();
    return json({ id: o.id, no: o.no, total: o.total, pay: o.pay, createdAt: o.created_at, lines: results.map((r) => lineOut(r, false)) });
  }
  if (a === 'orders' && b && c === 'confirm' && m === 'POST') {
    const o = await buyerOrder(env, b, url.searchParams.get('k') || '');
    await DB.prepare(`UPDATE lines SET status = 'done', updated_at = ? WHERE order_id = ? AND status = 'shipped' AND settled_at IS NULL`).bind(Date.now(), o.id).run();
    return json({ ok: true });
  }

  if (a === 'apply' && m === 'POST') {
    const x = await body(req);
    const s = {
      login: str(x.login, 20).toLowerCase(), pw: String(x.pw ?? ''), shop: str(x.shop, 20), owner: str(x.owner, 20),
      phone: digits(x.phone).slice(0, 13), bizno: digits(x.bizno).slice(0, 10), bank: str(x.bank, 60), intro: str(x.intro, 200),
    };
    if (!/^[a-z0-9_]{4,20}$/.test(s.login)) no(400, 'bad_login');
    if (s.pw.length < 8 || s.pw.length > 72) no(400, 'bad_pw');
    if (!s.shop || !s.owner || s.phone.length < 9 || x.agree !== true) no(400, 'invalid');
    const ip = await ipOf(req);
    const recent = await DB.prepare(`SELECT COUNT(*) AS n FROM sellers WHERE ip = ? AND created_at > ?`).bind(ip, Date.now() - 3600000).first();
    if (recent.n >= 3) no(429, 'too_many');
    if (await DB.prepare(`SELECT 1 FROM sellers WHERE login = ?`).bind(s.login).first()) no(409, 'login_taken');
    if (s.shop === '보블' || (await DB.prepare(`SELECT 1 FROM sellers WHERE lower(shop) = lower(?)`).bind(s.shop).first())) no(409, 'shop_taken');
    await DB.prepare(
      `INSERT INTO sellers (id, login, pw, shop, owner, phone, bizno, bank, intro, ip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), s.login, await hashPw(s.pw), s.shop, s.owner, s.phone, s.bizno, s.bank, s.intro, ip, Date.now()).run();
    return json({ ok: true }, 201);
  }

  if (a === 'login' && m === 'POST') {
    const x = await body(req);
    const login = str(x.login, 20).toLowerCase(), pw = String(x.pw ?? '').slice(0, 72);
    const s = await DB.prepare(`SELECT * FROM sellers WHERE login = ?`).bind(login).first();
    const now = Date.now();
    if (s && s.lock_until > now) no(423, 'locked');
    if (!s || !(await checkPw(pw, s.pw))) {
      if (s) {
        const fails = s.fails + 1; // 5번 틀리면 10분 잠금
        await DB.prepare(`UPDATE sellers SET fails = ?, lock_until = ? WHERE id = ?`)
          .bind(fails >= 5 ? 0 : fails, fails >= 5 ? now + 600000 : 0, s.id).run();
      }
      no(401, 'bad_login');
    }
    const token = hex(rand(32));
    await DB.batch([
      DB.prepare(`UPDATE sellers SET fails = 0, lock_until = 0 WHERE id = ?`).bind(s.id),
      DB.prepare(`DELETE FROM sessions WHERE expires < ?`).bind(now),
      DB.prepare(`INSERT INTO sessions (token, seller_id, expires) VALUES (?, ?, ?)`).bind(await sha(token), s.id, now + SESSION),
    ]);
    return json({ token, seller: mine(s) });
  }

  // ----- 로그인한 사람 -----
  const u = await who(req, env);

  if (a === 'auth' && m === 'GET') return u?.role === 'admin' ? json({ ok: true }) : json({ ok: false }, 401);
  if (a === 'me' && m === 'GET') {
    needUser(u);
    const rate = await globalRate(env);
    return json(u.role === 'admin' ? { role: 'admin', rate } : { role: 'seller', seller: mine(u.seller), baseRate: rate });
  }
  if (a === 'me' && m === 'PATCH') {
    if (needUser(u).role !== 'seller') no(403, 'forbidden');
    const x = await body(req);
    const phone = digits(x.phone).slice(0, 13);
    if (phone.length < 9) no(400, 'invalid');
    await DB.prepare(`UPDATE sellers SET phone = ?, bank = ?, intro = ? WHERE id = ?`)
      .bind(phone, str(x.bank, 60), str(x.intro, 200), u.seller.id).run();
    return json({ ok: true });
  }
  if (a === 'logout' && m === 'POST') {
    const t = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('authorization') || '');
    if (t) await DB.prepare(`DELETE FROM sessions WHERE token = ?`).bind(await sha(t[1])).run();
    return json({ ok: true });
  }

  if (a === 'img' && !b && m === 'POST') {
    needWriter(u);
    const type = (req.headers.get('content-type') || '').split(';')[0];
    if (!IMG_TYPES.includes(type)) no(415, 'unsupported_type');
    const buf = await req.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > MAX_IMG) no(413, 'too_large');
    const id = crypto.randomUUID();
    await env.BOBLE.put('img:' + id, buf, { metadata: { type } });
    return json({ url: '/api/img/' + id });
  }

  if (a === 'products' && !b && m === 'POST') {
    needWriter(u);
    const item = cleanProduct(await body(req));
    if (!item) no(400, 'invalid');
    const sellerId = u.role === 'seller' ? u.seller.id : '';
    const cnt = await DB.prepare(`SELECT COUNT(*) AS n FROM products WHERE seller_id = ?`).bind(sellerId).first();
    if (cnt.n >= (sellerId ? 300 : 1000)) no(409, 'quota_exceeded');
    const id = crypto.randomUUID(), now = Date.now();
    await DB.prepare(`INSERT INTO products (id, seller_id, data, created_at) VALUES (?, ?, ?, ?)`).bind(id, sellerId, JSON.stringify(item), now).run();
    return json({ ...item, id, sellerId, createdAt: now }, 201);
  }
  if ((a === 'products' || a === 'posts') && b && m === 'DELETE') {
    needUser(u);
    const row = await DB.prepare(`SELECT * FROM ${a} WHERE id = ?`).bind(b).first();
    if (!row) no(404, 'not_found');
    if (u.role !== 'admin' && (a === 'posts' || row.seller_id !== u.seller.id)) no(403, 'forbidden');
    await DB.prepare(`DELETE FROM ${a} WHERE id = ?`).bind(b).run();
    const pic = JSON.parse(row.data).img;
    if (pic) await env.BOBLE.delete('img:' + pic.split('/').pop());
    return json({ ok: true });
  }
  if (a === 'posts' && !b && m === 'POST') {
    needAdmin(u);
    const item = cleanPost(await body(req));
    if (!item) no(400, 'invalid');
    const id = crypto.randomUUID(), now = Date.now();
    await DB.prepare(`INSERT INTO posts (id, data, created_at) VALUES (?, ?, ?)`).bind(id, JSON.stringify(item), now).run();
    return json({ ...item, id, createdAt: now }, 201);
  }

  // ----- 판매자·관리자 관리 화면 (판매자는 자기 것만) -----
  if (a === 'manage') {
    needUser(u);
    const sid = u.role === 'seller' ? u.seller.id : undefined;
    if (b === 'products' && m === 'GET') {
      const q = `SELECT p.*, s.shop, s.status FROM products p LEFT JOIN sellers s ON s.id = p.seller_id`;
      const { results } = await (sid === undefined
        ? DB.prepare(`${q} ORDER BY p.created_at DESC LIMIT 2000`)
        : DB.prepare(`${q} WHERE p.seller_id = ? ORDER BY p.created_at DESC`).bind(sid)).all();
      return json(results.map(productOut));
    }
    if (b === 'orders' && m === 'GET') {
      const { results } = await (sid === undefined
        ? DB.prepare(`${LINE_SELECT} ORDER BY l.id DESC LIMIT 500`)
        : DB.prepare(`${LINE_SELECT} WHERE l.seller_id = ? ORDER BY l.id DESC LIMIT 500`).bind(sid)).all();
      return json(results.map((r) => lineOut(r, true)));
    }
    if (b === 'lines' && c && m === 'PATCH') {
      const line = await DB.prepare(`SELECT * FROM lines WHERE id = ?`).bind(Number(c) || 0).first();
      if (!line || (sid !== undefined && line.seller_id !== sid)) no(404, 'not_found');
      if (line.settled_at) no(409, 'settled');
      const x = await body(req);
      const to = String(x.status || line.status);
      const courier = str(x.courier ?? line.courier, 20), tracking = str(x.tracking ?? line.tracking, 30);
      const allowed = u.role === 'admin'
        ? ['new', 'shipped', 'done', 'cancel'].includes(to)
        : (line.status === 'new' && ['shipped', 'cancel'].includes(to)) || (line.status === 'shipped' && to === 'shipped');
      if (!allowed) no(400, 'bad_status');
      if (to === 'shipped' && (!courier || !tracking)) no(400, 'need_tracking');
      await DB.prepare(`UPDATE lines SET status = ?, courier = ?, tracking = ?, updated_at = ? WHERE id = ?`)
        .bind(to, courier, tracking, to === line.status ? line.updated_at : Date.now(), line.id).run();
      return json({ ok: true });
    }
    if (b === 'settle' && m === 'GET') {
      const sum = await settleSummary(env, sid);
      return json(sid === undefined ? sum : sum[sid] || { sellerId: sid });
    }
  }

  // ----- 관리자만 -----
  if (a === 'admin') {
    needAdmin(u);
    if (b === 'sellers' && !c && m === 'GET') {
      const { results } = await DB.prepare(
        `SELECT s.*, (SELECT COUNT(*) FROM products p WHERE p.seller_id = s.id) AS products FROM sellers s ORDER BY s.created_at DESC`,
      ).all();
      return json(results.map((s) => ({ ...mine(s), products: s.products })));
    }
    if (b === 'sellers' && c && m === 'PATCH') {
      const x = await body(req);
      const s = await DB.prepare(`SELECT * FROM sellers WHERE id = ?`).bind(c).first();
      if (!s) no(404, 'not_found');
      const status = ['pending', 'active', 'paused'].includes(x.status) ? x.status : s.status;
      let rate = s.rate;
      if ('rate' in x) {
        rate = x.rate === null || x.rate === '' ? null : rateOf(x.rate);
        if (rate === null && x.rate !== null && x.rate !== '') no(400, 'bad_rate');
      }
      await DB.prepare(`UPDATE sellers SET status = ?, rate = ? WHERE id = ?`).bind(status, rate, c).run();
      return json({ ok: true });
    }
    if (b === 'settings' && m === 'PUT') {
      const rate = rateOf((await body(req)).rate);
      if (rate === null) no(400, 'bad_rate');
      await DB.prepare(`INSERT OR REPLACE INTO settings (k, v) VALUES ('rate', ?)`).bind(String(rate)).run();
      return json({ ok: true, rate });
    }
    if (b === 'settle' && c !== undefined && m === 'POST') {
      const sellerId = c === '_' ? '' : c; // '_' = 보블 직영
      const now = Date.now();
      const r = await DB.prepare(
        `UPDATE lines SET settled_at = ? WHERE seller_id = ? AND settled_at IS NULL AND (status = 'done' OR (status = 'shipped' AND updated_at < ?))`,
      ).bind(now, sellerId, now - AUTO_CONFIRM).run();
      return json({ ok: true, count: r.meta?.changes ?? 0 });
    }
  }

  no(404, 'not_found');
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(req, env, url); }
      catch (e) {
        if (e instanceof Fail) return json({ error: e.code }, e.status);
        console.error(e);
        return json({ error: 'server_error' }, 500);
      }
    }
    return env.ASSETS.fetch(req);
  },
};
