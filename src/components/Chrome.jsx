import { useApp } from '../AppContext.js';
import { TABS } from '../data.js';
import { Icon } from './Art.jsx';

const TITLES = { seller: '판매자 센터', shop: '가게', orders: '주문 내역', post: '보블 소식', cat: '카테고리', product: '상품 상세', cart: '장바구니', likes: '찜', my: '마이', look: '코디', checkout: '주문서', done: '주문 완료' };

export function Header() {
  const { S, go, back, setTab, cartCount } = useApp();
  const cnt = cartCount;
  const cartBtn = (
    <button className="ic" onClick={() => go('cart')} aria-label={`장바구니 ${cnt}개`}>
      <Icon name="cart" />{cnt > 0 && <span className="badge">{cnt}</span>}
    </button>
  );

  if (S.view === 'home') {
    return (
      <header className="top">
        <div className="bar">
          <span className="logo" aria-label="보블"><img src="./logo.svg" alt="" width="38" height="30" /><span className="word">Boble</span></span>
          <div style={{ display: 'flex' }}>
            <button className="ic" onClick={() => go('cat')} aria-label="검색"><Icon name="search" /></button>
            {cartBtn}
          </div>
        </div>
        <div className="tabs">
          {TABS.map((t, i) => <button key={t} aria-pressed={S.tab === i} onClick={() => setTab(i)}>{t}</button>)}
        </div>
      </header>
    );
  }

  const root = ['cat', 'likes', 'my'].includes(S.view);
  const homeRight = ['cart', 'checkout', 'done', 'seller'].includes(S.view);
  return (
    <header className="top">
      <div className="bar" style={{ paddingLeft: 6 }}>
        {root ? <span className="ic" /> : <button className="ic" onClick={back} aria-label="뒤로 가기"><Icon name="back" /></button>}
        <b style={{ fontSize: 16 }}>{TITLES[S.view]}</b>
        {homeRight ? <button className="ic" onClick={() => go('home')} aria-label="홈으로"><Icon name="home" /></button> : cartBtn}
      </div>
    </header>
  );
}

const TABBAR = [['home', '홈', 'home'], ['cat', '카테고리', 'menu'], ['look', '코디', 'look'], ['likes', '찜', 'heart'], ['my', '마이', 'me']];

export function TabBar() {
  const { S, go } = useApp();
  if (['product', 'cart', 'checkout', 'seller'].includes(S.view)) return null;
  return (
    <nav className="nav" aria-label="하단 메뉴">
      {TABBAR.map(([v, l, i]) => (
        <button key={v} aria-current={S.view === v ? 'page' : 'false'} onClick={() => (v === 'look' ? go('look', { look: S.look ?? 0 }) : go(v))}>
          <Icon name={i} />{l}
        </button>
      ))}
    </nav>
  );
}

export function Toast({ text }) {
  if (!text) return null;
  return <div className="toast" role="status">{text}</div>;
}
