// 판매자 센터용 저장소.
// - Cloudflare 사이트(/api 서버가 있는 곳): 모든 손님이 같은 상품·글을 본다. 올리기는 판매자 비밀번호 필요.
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

const KEY = 'boble-seller-key';
const getKey = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };

function cloudBackend(sellReady) {
  const listeners = {};
  const fail = (code) => Object.assign(new Error(code), { code });
  const call = async (path, opts = {}) => {
    const r = await fetch('/api/' + path, { ...opts, headers: { ...(opts.headers || {}), 'x-boble-key': getKey() } });
    if (r.status === 401) throw fail('unauthorized');
    if (r.status === 409) throw fail('quota_exceeded');
    if (r.status === 413) throw fail('too_large');
    if (r.status === 415) throw fail('unsupported_type');
    if (!r.ok) throw fail('server_error');
    return r.json();
  };
  const refresh = async (path) => {
    try {
      const list = await call(path);
      (listeners[path] || []).forEach((cb) => cb(list));
    } catch { /* 다음 새로고침 때 다시 시도 */ }
  };
  return {
    kind: 'cloud',
    canSell: true,
    sellReady,
    needsKey: true,
    hasKey: () => !!getKey(),
    async login(key) {
      try { localStorage.setItem(KEY, key); } catch { /* 무시 */ }
      try { await call('auth'); return true; }
      catch (e) { try { localStorage.removeItem(KEY); } catch { /* 무시 */ } if (e.code === 'unauthorized') return false; throw e; }
    },
    logout() { try { localStorage.removeItem(KEY); } catch { /* 무시 */ } },
    subscribe(path, cb) {
      (listeners[path] ||= []).push(cb);
      refresh(path);
      return () => { listeners[path] = listeners[path].filter((x) => x !== cb); };
    },
    async add(path, data, file) {
      let img = '';
      if (file) {
        const blob = await resize(file, 1200, true);
        img = (await call('img', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: blob })).url;
      }
      await call(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...data, img }) });
      await refresh(path);
    },
    async remove(path, item) {
      await call(`${path}/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      await refresh(path);
    },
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
  if (cloud) return cloudBackend(!!cloud.sell);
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
