import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppContext } from './AppContext.js';
import { PRODUCTS, CAT_SHAPE, COLORS, KINDS, PAYS } from './data.js';
import { connectBackend } from './backend.js';
import { Header, TabBar, Toast } from './components/Chrome.jsx';
import { Home, Category, Product, Look, Likes, My, Post, ShopPage, Orders } from './views/Shop.jsx';
import { Cart, Checkout, Done } from './views/Order.jsx';
import Seller from './views/Seller.jsx';

const VIEWS = { home: Home, cat: Category, product: Product, look: Look, likes: Likes, my: My, post: Post, shop: ShopPage, orders: Orders, cart: Cart, checkout: Checkout, done: Done, seller: Seller };
const KEEP = ['view', 'pid', 'look', 'postId', 'shopId']; // 뒤로 가기 때 되돌릴 값

function loadSaved() {
  try {
    const s = JSON.parse(localStorage.getItem('boble') || '{}');
    return {
      likes: (s.likes || []).map(String),
      cart: (s.cart || []).map((c) => ({ ...c, id: String(c.id) })),
    };
  } catch { return { likes: [], cart: [] }; }
}

const initial = () => ({
  view: 'home', tab: 0, cat: '전체', pid: 1, shot: 0, color: 0, size: 1, look: null,
  pay: 0, order: null, form: {}, stab: 0, postId: null, shopId: '', ...loadSaved(),
});

function normProduct(x) {
  const colors = (Array.isArray(x.colors) ? x.colors : []).map(String).filter((c) => COLORS[c]);
  const price = +x.price || 0, orig = Math.max(+x.orig || 0, price);
  return {
    id: 'd_' + x.id, dbid: x.id, sellerId: String(x.sellerId || ''), shop: String(x.shop || '보블'), cat: String(x.cat || '상의'), shape: CAT_SHAPE[x.cat] || 'top', name: String(x.name || '상품'),
    orig: orig || 1, price, colors: colors.length ? colors : ['블랙'], sizes: (Array.isArray(x.sizes) ? x.sizes : []).map(String).slice(0, 8),
    desc: String(x.desc || ''), img: String(x.img || ''), bg: '#ecebe7', badge: 'N', rv: 0, star: 0, isNew: true, createdAt: +x.createdAt || 0,
  };
}
const normPost = (x) => ({
  id: x.id, kind: KINDS.includes(x.kind) ? x.kind : '공지', title: String(x.title || ''), body: String(x.body || ''),
  img: String(x.img || ''), createdAt: +x.createdAt || 0,
});

export default function App() {
  const [S, setS] = useState(initial);
  const [toastText, setToastText] = useState('');
  const [backend, setBackend] = useState(null);
  const [userProducts, setUserProducts] = useState([]);
  const [posts, setPosts] = useState([]);
  const hist = useRef([]);
  const toastTimer = useRef(0);

  // 찜·장바구니는 기기에 저장
  useEffect(() => {
    try { localStorage.setItem('boble', JSON.stringify({ likes: S.likes, cart: S.cart })); } catch { /* 저장 실패는 무시 */ }
  }, [S.likes, S.cart]);

  // 판매자 상품·글 불러오기
  useEffect(() => {
    let unsubs = [], alive = true;
    connectBackend().then((b) => {
      if (!alive) return;
      setBackend(b);
      unsubs = [
        b.subscribe('products', (list) => setUserProducts(list.map(normProduct))),
        b.subscribe('posts', (list) => setPosts(list.map(normPost))),
      ];
    });
    return () => { alive = false; unsubs.forEach((u) => typeof u === 'function' && u()); };
  }, []);

  const toast = useCallback((t) => {
    clearTimeout(toastTimer.current);
    setToastText(t);
    toastTimer.current = setTimeout(() => setToastText(''), 1600);
  }, []);

  const set = useCallback((patch) => setS((s) => ({ ...s, ...(typeof patch === 'function' ? patch(s) : patch) })), []);

  // 탭 이동: 기록을 비우고 이동
  const go = useCallback((view, extra = {}) => {
    hist.current = [];
    set({ view, ...extra });
    window.scrollTo(0, 0);
  }, [set]);

  // 하위 화면으로 이동: 뒤로 가기 기록을 남김 (휴대폰 뒤로 가기 버튼과도 연결)
  const nav = useCallback((view, extra = {}) => {
    setS((s) => {
      hist.current.push(Object.fromEntries(KEEP.map((k) => [k, s[k]])));
      return { ...s, view, ...extra };
    });
    try { window.history.pushState({ boble: true }, ''); } catch { /* 샌드박스에서는 무시 */ }
    window.scrollTo(0, 0);
  }, []);

  const popBack = useCallback(() => {
    const h = hist.current.pop();
    set(h || { view: 'home' });
    window.scrollTo(0, 0);
  }, [set]);

  const back = useCallback(() => {
    if (window.history.state?.boble) window.history.back();
    else popBack();
  }, [popBack]);

  useEffect(() => {
    const onPop = () => popBack();
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [popBack]);

  const all = useMemo(() => userProducts.concat(PRODUCTS), [userProducts]);
  const byId = useCallback((id) => all.find((p) => String(p.id) === String(id)), [all]);

  const ctx = {
    S, set, go, nav, back, toast, backend, all, byId, posts, userProducts,
    seed: PRODUCTS,
    cartCount: S.cart.reduce((a, c) => a + c.qty, 0),
    setTab: (i) => (S.view === 'home' ? set({ tab: i }) : nav('home', { tab: i })),
    openProduct: (id) => nav('product', { pid: String(id), shot: 0, color: 0, size: 1 }),
    toggleLike: (id) => {
      id = String(id);
      const had = S.likes.includes(id);
      set({ likes: had ? S.likes.filter((x) => x !== id) : [...S.likes, id] });
      toast(had ? '찜을 해제했어요' : '찜 목록에 담았어요');
    },
    addToCart: (id, color, size, qty = 1) => {
      id = String(id);
      set((s) => {
        const i = s.cart.findIndex((c) => c.id === id && c.color === color && c.size === size);
        const cart = i < 0 ? [...s.cart, { id, color, size, qty, on: true }]
          : s.cart.map((c, k) => (k === i ? { ...c, qty: Math.min(9, c.qty + qty) } : c));
        return { cart };
      });
    },
    updateCart: (fn) => set((s) => ({ cart: fn(s.cart) })),
    // 주문: Cloudflare 사이트에서는 서버에 주문을 넣고, 그 밖에서는 시험용 주문번호만 만든다
    placeOrder: async (t) => {
      let no, tot = t.tot;
      if (backend?.kind === 'cloud') {
        const items = S.cart.filter((c) => c.on && byId(c.id)).map((c) => ({ pid: c.id, color: c.color, size: c.size, qty: c.qty }));
        const o = await backend.order({ items, buyer: { name: S.form.nm, phone: S.form.ph, addr: S.form.ad }, pay: PAYS[S.pay] });
        no = o.no; tot = o.total;
      } else {
        const d = new Date(), p2 = (n) => String(n).padStart(2, '0');
        no = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${Math.floor(Math.random() * 9000) + 1000}`;
      }
      set((s) => ({ cart: s.cart.filter((c) => !c.on), form: {} }));
      go('done', { order: { no, tot, n: t.n, saved: backend?.kind === 'cloud' } });
    },
    resetData: () => { set({ likes: [], cart: [] }); toast('찜과 장바구니를 비웠어요'); },
  };

  let view = S.view;
  if (!VIEWS[view] || (view === 'done' && !S.order)) view = 'home';
  const View = VIEWS[view];

  return (
    <AppContext.Provider value={ctx}>
      <div id="app">
        <Header />
        <main><View /></main>
        <TabBar />
        <Toast text={toastText} />
      </div>
    </AppContext.Provider>
  );
}
