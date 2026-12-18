// 보블 서버 (Cloudflare Worker)
// - /api/* : 판매자가 올린 상품·글·사진을 KV에 저장하고 모든 손님에게 보여 준다.
// - 그 밖의 주소 : dist/ 의 앱 화면을 그대로 보낸다.
// 쓰기(올리기·지우기)는 Cloudflare에 저장한 ADMIN_KEY 비밀번호를 아는 사람만 할 수 있다.

const KINDS = ['products', 'posts'];
const CATS = ['상의', '아우터', '바지', '셔츠', '니트', '신발', '가방', '모자', '후드'];
const COLORS = ['블랙', '크림', '네이비', '차콜', '베이지', '그레이', '화이트', '카키', '브라운', '블루'];
const SIZES = ['FREE', 'S', 'M', 'L', 'XL', 'XXL'];
const POST_KINDS = ['공지', '코디', '이벤트'];
const IMG_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMG = 3 * 1024 * 1024;
const MAX_ITEMS = 500;
const IMG_PATH = /^\/api\/img\/[0-9a-f-]{36}$/;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const str = (v, max) => String(v ?? '').trim().slice(0, max);
const int = (v) => Math.max(0, Math.min(100_000_000, Math.round(Number(v) || 0)));
const pick = (arr, allowed, max) => (Array.isArray(arr) ? [...new Set(arr.map(String))].filter((x) => allowed.includes(x)).slice(0, max) : []);
const img = (v) => (IMG_PATH.test(String(v || '')) ? String(v) : '');

function clean(kind, b) {
  if (kind === 'products') {
    const name = str(b.name, 40), price = int(b.price);
    const colors = pick(b.colors, COLORS, 10), sizes = pick(b.sizes, SIZES, 8);
    if (!name || !price || !colors.length || !sizes.length) return null;
    return {
      name, price, orig: Math.max(int(b.orig), price), colors, sizes,
      cat: CATS.includes(b.cat) ? b.cat : '상의', desc: str(b.desc, 1000), img: img(b.img),
    };
  }
  const title = str(b.title, 60), body = str(b.body, 3000);
  if (!title || !body) return null;
  return { kind: POST_KINDS.includes(b.kind) ? b.kind : '공지', title, body, img: img(b.img) };
}

async function sameKey(given, expected) {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([given, expected].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))));
  return crypto.subtle.timingSafeEqual(a, b);
}

async function authed(req, env) {
  const key = req.headers.get('x-boble-key') || '';
  return !!env.ADMIN_KEY && !!key && sameKey(key, env.ADMIN_KEY);
}

const list = async (env, kind) => (await env.BOBLE.get(kind, 'json')) || [];

async function api(req, env, url) {
  const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]
  const [, a, b] = parts;
  const m = req.method;

  if (a === 'health' && m === 'GET') return json({ ok: true, sell: !!env.ADMIN_KEY });
  if (a === 'auth' && m === 'GET') return (await authed(req, env)) ? json({ ok: true }) : json({ ok: false }, 401);

  if (a === 'img' && b && m === 'GET') {
    if (!/^[0-9a-f-]{36}$/.test(b)) return json({ error: 'not_found' }, 404);
    const { value, metadata } = await env.BOBLE.getWithMetadata('img:' + b, 'arrayBuffer');
    if (!value) return json({ error: 'not_found' }, 404);
    return new Response(value, {
      headers: { 'content-type': metadata?.type || 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable' },
    });
  }

  if (KINDS.includes(a) && !b && m === 'GET') return json(await list(env, a));

  // 여기부터는 판매자만
  if (!(await authed(req, env))) return json({ error: 'unauthorized' }, 401);

  if (a === 'img' && !b && m === 'POST') {
    const type = (req.headers.get('content-type') || '').split(';')[0];
    if (!IMG_TYPES.includes(type)) return json({ error: 'unsupported_type' }, 415);
    const body = await req.arrayBuffer();
    if (!body.byteLength || body.byteLength > MAX_IMG) return json({ error: 'too_large' }, 413);
    const id = crypto.randomUUID();
    await env.BOBLE.put('img:' + id, body, { metadata: { type } });
    return json({ url: '/api/img/' + id });
  }

  if (KINDS.includes(a) && !b && m === 'POST') {
    let input;
    try { input = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
    const item = clean(a, input || {});
    if (!item) return json({ error: 'invalid' }, 400);
    const items = await list(env, a);
    if (items.length >= MAX_ITEMS) return json({ error: 'quota_exceeded' }, 409);
    const saved = { ...item, id: crypto.randomUUID(), createdAt: Date.now() };
    await env.BOBLE.put(a, JSON.stringify([saved, ...items]));
    return json(saved, 201);
  }

  if (KINDS.includes(a) && b && m === 'DELETE') {
    const items = await list(env, a);
    const gone = items.find((x) => x.id === b);
    if (!gone) return json({ error: 'not_found' }, 404);
    await env.BOBLE.put(a, JSON.stringify(items.filter((x) => x.id !== b)));
    if (gone.img) await env.BOBLE.delete('img:' + gone.img.split('/').pop());
    return json({ ok: true });
  }

  return json({ error: 'not_found' }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(req, env, url); }
      catch { return json({ error: 'server_error' }, 500); }
    }
    return env.ASSETS.fetch(req);
  },
};
