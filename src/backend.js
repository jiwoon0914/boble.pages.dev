// 판매자 센터용 저장소.
// - Cloudflare 사이트(/api 서버가 있는 곳): 입점형 쇼핑몰. 판매자 계정·주문·정산까지 서버에 저장한다.
// - Claude 아티팩트 안: 공유 DB/파일 저장소(window.claude)를 쓴다.
// - 그 밖(GitHub Pages, 설치된 앱 등): 이 기기의 localStorage에 저장한다.

const safeId = (v) => (/^[A-Za-z0-9_.:~@+-]{1,200}$/.test(String(v || '')) ? String(v) : '');

export const imgSrc = (img) => {
  if (!img) return '';
  if (img.startsWith('data:image/')) return img;
  if (/^\/api\/img\/[0-9a-f-]{36}$/.test(img)) return img;
  const id = safeId(img);
  return id ? `/_blob/${encodeURIComponent(id)}` : '';
};

function claudeBackend(DB, ASSETS) {
  return {
    kind: 'claude',
    canSell: !!ASSETS,
    subscribe(path, cb, onErr) {
      return DB.collection(path).orderBy('createdAt', 'desc').onSnapshot(
        (q) => cb(q.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }))),
        onErr || (() => {}),
      );
    },
    async add(path, data, file) {
      let img = '';
      if (file) {
        const r = await ASSETS.upload(file);
        img = safeId(r && r.id);
      }
      await DB.collection(path).doc().set({ ...data, img, createdAt: Date.now() });
    },
    async remove(path, item) {
      await DB.doc(`${path}/${item.id}`).delete();
      if (item.img && !item.img.startsWith('data:')) ASSETS.delete(item.img).catch(() => {});
    },
  };
}

function resize(file, max = 900, asBlob = false) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height));
      const c = document.createElement('canvas');
      c.width = Math.round(im.width * k);
      c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      if (asBlob) c.toBlob((b) => (b ? resolve(b) : reject(Object.assign(new Error('이 사진은 열 수 없어요.'), { code: 'unsupported_type' }))), 'image/jpeg', 0.82);
      else resolve(c.toDataURL('image/jpeg', 0.8));
    };
    im.onerror = () => {
      URL.revokeObjectURL(url);
      reject(Object.assign(new Error('이 사진은 열 수 없어요.'), { code: 'unsupported_type' }));
    };
    im.src = url;
  });
}

function localBackend() {
  const listeners = {};
  const key = (p) => 'boble-' + p;
  const read = (p) => { try { return JSON.parse(localStorage.getItem(key(p)) || '[]'); } catch { return []; } };
  const write = (p, list) => {
    try { localStorage.setItem(key(p), JSON.stringify(list)); }
    catch { throw Object.assign(new Error('quota'), { code: 'quota_exceeded' }); }
    (listeners[p] || []).forEach((cb) => cb(list));
  };
  return {
    kind: 'local',
    canSell: true,
    subscribe(path, cb) {
      (listeners[path] ||= []).push(cb);
      cb(read(path));
      return () => { listeners[path] = listeners[path].filter((x) => x !== cb); };
    },
    async add(path, data, file) {
      const img = file ? await resize(file) : '';
      const id = Date.now().toString(36) + crypto.randomUUID().slice(0, 5);
      write(path, [{ ...data, id, img, createdAt: Date.now() }, ...read(path)]);
    },
    async remove(path, item) {
      write(path, read(path).filter((x) => x.id !== item.id));
    },
  };
}

// 로그인 정보: 관리자 {role:'admin', key} 또는 판매자 {role:'seller', token}
const SESSION = 'boble-session';
function readSession() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION) || 'null');
    if (s) return s;
    const old = localStorage.getItem('boble-seller-key'); // 예전 버전의 관리자 비밀번호
    return old ? { role: 'admin', key: old } : null;
  } catch { return null; }
}
function writeSession(s) {
  try {
    localStorage.removeItem('boble-seller-key');
    if (s) localStorage.setItem(SESSION, JSON.stringify(s)); else localStorage.removeItem(SESSION);
  } catch { /* 무시 */ }
}

// 주문한 기기에 남겨 두는 내 주문 목록 (주문 조회 열쇠 포함)
const ORDERS = 'boble-orders';
export function myOrders() {
  try { return JSON.parse(localStorage.getItem(ORDERS) || '[]'); } catch { return []; }
}
function saveOrder(o) {
  try { localStorage.setItem(ORDERS, JSON.stringify([o, ...myOrders()].slice(0, 50))); } catch { /* 무시 */ }
}

function cloudBackend(health) {
  const listeners = {};
  const fail = (code) => Object.assign(new Error(code), { code });
  const headers = () => {
    const s = readSession();
    if (s?.role === 'admin') return { 'x-boble-key': s.key };
    if (s?.role === 'seller') return { authorization: 'Bearer ' + s.token };
    return {};
  };
  const call = async (path, opts = {}) => {
    let r;
    try { r = await fetch('/api/' + path, { ...opts, headers: { ...headers(), ...(opts.headers || {}) } }); }
    catch { throw fail('offline'); }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw fail(data.error || (r.status === 401 ? 'unauthorized' : 'server_error'));
    return data;
  };
  const send = (method, path, body) => call(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
  const refresh = async (path) => {
    try {
      const list = await call(path);
      (listeners[path] || []).forEach((cb) => cb(list));
    } catch { /* 다음 새로고침 때 다시 시도 */ }
  };
  return {
    kind: 'cloud',
    canSell: true,
    sellReady: !!health.sell,
    market: !!health.market,
    session: () => readSession(),
    get: (path) => call(path),
    send,
    async loginAdmin(key) {
      writeSession({ role: 'admin', key });
      try { await call('auth'); return true; }
      catch (e) { writeSession(null); if (e.code === 'unauthorized') return false; throw e; }
    },
    async loginSeller(login, pw) {
      const r = await send('POST', 'login', { login, pw });
      writeSession({ role: 'seller', token: r.token });
      return r.seller;
    },
    apply: (form) => send('POST', 'apply', form),
    async logout() {
      if (readSession()?.role === 'seller') await send('POST', 'logout').catch(() => {});
      writeSession(null);
    },
    forget: () => writeSession(null),
    subscribe(path, cb) {
      (listeners[path] ||= []).push(cb);
      refresh(path);
      return () => { listeners[path] = listeners[path].filter((x) => x !== cb); };
    },
    refresh,
    async add(path, data, file) {
      let img = '';
      if (file) {
        const blob = await resize(file, 1200, true);
        img = (await call('img', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: blob })).url;
      }
      await send('POST', path, { ...data, img });
      await refresh(path);
    },
    async remove(path, item) {
      await call(`${path}/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      await refresh(path);
    },
    async order(payload) {
      const o = await send('POST', 'orders', payload);
      saveOrder({ id: o.id, no: o.no, key: o.key, total: o.total, createdAt: o.createdAt });
      return o;
    },
    getOrder: (o) => call(`orders/${encodeURIComponent(o.id)}?k=${encodeURIComponent(o.key)}`),
    confirmOrder: (o) => call(`orders/${encodeURIComponent(o.id)}/confirm?k=${encodeURIComponent(o.key)}`, { method: 'POST' }),
  };
}

async function probeCloud() {
  if (!/^https?:$/.test(location.protocol)) return null;
  try {
    const r = await fetch('/api/health', { cache: 'no-store' });
    if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return null;
    const h = await r.json();
    return h && h.ok ? h : null;
  } catch { return null; }
}

export async function connectBackend() {
  const cloud = await probeCloud();
  if (cloud) return cloudBackend(cloud);
  const load = window.claude?.use ? (k) => window.claude.use(k) : null;
  if (load) {
    let DB = null, ASSETS = null;
    try { DB = await load('db'); } catch { DB = null; }
    try { ASSETS = await load('assets'); } catch { ASSETS = null; }
    if (DB) return claudeBackend(DB, ASSETS);
    return { kind: 'none', canSell: false, subscribe: () => () => {} };
  }
  return localBackend();
}
