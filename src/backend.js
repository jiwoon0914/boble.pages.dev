// 판매자 센터용 저장소.
// Claude 아티팩트 안에서 열리면 공유 DB/파일 저장소(window.claude)를 쓰고,
// 일반 브라우저나 설치된 앱에서는 이 기기의 localStorage에 저장한다.

const safeId = (v) => (/^[A-Za-z0-9_.:~@+-]{1,200}$/.test(String(v || '')) ? String(v) : '');

export const imgSrc = (img) => {
  if (!img) return '';
  if (img.startsWith('data:image/')) return img;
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

function resize(file, max = 900) {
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
      resolve(c.toDataURL('image/jpeg', 0.8));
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
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      write(path, [{ ...data, id, img, createdAt: Date.now() }, ...read(path)]);
    },
    async remove(path, item) {
      write(path, read(path).filter((x) => x.id !== item.id));
    },
  };
}

export async function connectBackend() {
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
