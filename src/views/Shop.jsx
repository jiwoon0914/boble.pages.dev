import { useEffect, useRef } from 'react';
import { useApp } from '../AppContext.js';
import { CATS, COLORS, LOOKS, SHAPES, SIZES, won, off, fmtDate } from '../data.js';
import { imgSrc } from '../backend.js';
import { Garment, Icon, Pic } from '../components/Art.jsx';
import { Grid, HeartButton } from '../components/ProductCard.jsx';

const Empty = ({ title, children }) => (
  <div className="empty">{title && <b style={{ color: 'var(--ink)', fontSize: 17 }}>{title}</b>}{children}</div>
);

function LookCard({ l, onClick, style, big }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className="look" onClick={onClick} style={{ background: l.bg, ...style }}>
      <svg viewBox="0 0 100 100" aria-hidden="true"><path d={SHAPES[l.shape]} fill={l.c} stroke="rgba(255,255,255,.5)" strokeWidth="1.2" /></svg>
      <span>{l.tag}</span>
      <b style={big ? { fontSize: 22 } : undefined}>{l.title}</b>
    </Tag>
  );
}

function PostCard({ p }) {
  const { nav } = useApp();
  return (
    <button className="pst" onClick={() => nav('post', { postId: p.id })}>
      {p.img && <span className="pimg"><img src={imgSrc(p.img)} alt="" /></span>}
      <span className="pk">{p.kind}</span>
      <b>{p.title}</b>
      <span className="meta">{fmtDate(p.createdAt)}</span>
    </button>
  );
}

export function Home() {
  const { S, all, seed, posts, nav, setTab, openProduct, toast } = useApp();
  let list = all.slice(), title = '보블 추천 아이템';
  if (S.tab === 1) { list.sort((a, b) => b.rv - a.rv); title = '지금 많이 팔린 아이템'; }
  if (S.tab === 2) { list = list.filter((p) => p.isNew); title = '새로 들어온 신상'; }
  if (S.tab === 3) { list.sort((a, b) => (1 - b.price / b.orig) - (1 - a.price / a.orig)); title = '할인 많이 하는 아이템'; }
  const rank = seed.slice().sort((a, b) => b.rv - a.rv).slice(0, 5);

  return (
    <>
      <div className="hero">
        <svg viewBox="0 0 100 100" aria-hidden="true"><path d={SHAPES.outer} fill="#2e2e2e" stroke="#555" strokeWidth="1.2" /></svg>
        <span className="tag">겨울 아우터 기획전</span>
        <b>패딩부터 코트까지<br />최대 41% 할인</b>
        <span>이번 주 한정 · 1개만 사도 무료배송</span>
      </div>
      <div className="chips">
        <button onClick={() => toast('10% 쿠폰을 받았어요')} style={{ background: 'light-dark(#f1eee8,#2a241d)' }}>오늘의 쿠폰 받기</button>
        <button onClick={() => setTab(3)} style={{ background: 'light-dark(#e7ecf3,#1d2430)' }}>타임특가</button>
        <button onClick={() => nav('cat')}>카테고리 전체</button>
      </div>
      <div className="sec">
        <div className="cats">
          {CATS.map(([c, shape]) => (
            <button key={c} onClick={() => nav('cat', { cat: c })}><i><Garment shape={shape} fill="#d9d4ca" className="" /></i>{c}</button>
          ))}
        </div>
      </div>
      <div className="sec"><h2>{title}</h2><Grid list={list.slice(0, 6)} /></div>
      <div className="sec" style={{ padding: 0 }}>
        <h2 style={{ padding: '0 16px' }}>오늘의 코디<small>MD 추천</small></h2>
        <div className="looks">{LOOKS.map((l, i) => <LookCard key={i} l={l} onClick={() => nav('look', { look: i })} />)}</div>
      </div>
      {posts.length > 0 && (
        <div className="sec">
          <h2>보블 소식<small>{posts.length}개</small></h2>
          <div className="psts">{posts.slice(0, 6).map((p) => <PostCard key={p.id} p={p} />)}</div>
        </div>
      )}
      <div className="sec">
        <h2>실시간 랭킹</h2>
        {rank.map((p, i) => (
          <button key={p.id} className="rank" onClick={() => openProduct(p.id)}>
            <b>{i + 1}</b>
            <span className="ph" style={{ background: p.bg }}><Garment shape={p.shape} fill={COLORS[p.colors[0]]} /></span>
            <span style={{ display: 'flex', flexDirection: 'column' }}>
              <span className="nm" style={{ color: 'var(--ink)' }}>{p.name}</span>
              <span className="pr"><em>{off(p)}</em>{won(p.price)}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="sample">상품과 가격은 예시예요.</p>
    </>
  );
}

export function Category() {
  const { S, all, set } = useApp();
  const list = S.cat === '전체' ? all : S.cat === '후드' ? all.filter((p) => p.shape === 'hood') : all.filter((p) => p.cat === S.cat);
  return (
    <>
      <div className="chips">
        {CATS.map(([c]) => (
          <button key={c} aria-pressed={S.cat === c} onClick={() => set({ cat: c })}
            style={S.cat === c ? { background: 'var(--btn)', color: 'var(--btnInk)' } : undefined}>{c}</button>
        ))}
      </div>
      <div className="sec" style={{ marginTop: 18 }}>
        <h2>{S.cat}<small>{list.length}개</small></h2>
        {list.length ? <Grid list={list} /> : <Empty>아직 상품이 없어요</Empty>}
      </div>
    </>
  );
}

export function Product() {
  const { S, set, all, byId, addToCart, nav, toast } = useApp();
  const p = byId(S.pid) || all[0];
  const gal = useRef(null);
  const sizes = p.sizes?.length ? p.sizes : SIZES;
  const shades = p.img ? [p.bg] : [p.bg, '#ddd8cf', '#d3cec4', '#e9e6e0'];
  const color = p.colors[S.color] || p.colors[0];
  const match = all.filter((x) => x.cat !== p.cat && x.id !== p.id).slice(0, 4);

  useEffect(() => { if (gal.current) gal.current.scrollLeft = 0; }, [p.id]);

  const onScroll = () => {
    const g = gal.current;
    const i = Math.round(g.scrollLeft / g.clientWidth);
    if (i !== S.shot) set({ shot: i });
  };
  const goShot = (i) => {
    const g = gal.current;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    g.scrollTo({ left: g.clientWidth * i, behavior: reduce ? 'auto' : 'smooth' });
    set({ shot: i });
  };
  const add = (buy) => {
    addToCart(p.id, color, sizes[S.size] || sizes[0]);
    if (buy) nav('cart'); else toast('장바구니에 담았어요');
  };

  return (
    <>
      <div className="gal" ref={gal} onScroll={onScroll}>
        {shades.map((b, i) => <div key={i} style={{ background: b, position: 'relative' }}><Pic p={p} color={color} /></div>)}
      </div>
      {!p.img && (
        <div className="dots">
          {shades.map((_, i) => <button key={i} aria-label={`사진 ${i + 1}`} aria-current={S.shot === i} onClick={() => goShot(i)}><i /></button>)}
        </div>
      )}
      <div className="info">
        <span className="br">보블 스탠다드 ›</span>
        <h1>{p.name}</h1>
        <span className="meta">{p.rv ? `★ ${p.star} · 리뷰 ${p.rv.toLocaleString()}개` : '새로 올라온 상품'}</span>
        <s>{won(p.orig)}</s>
        <div className="big"><em>{off(p)}</em>{won(p.price)}</div>
      </div>
      <div className="coupon">
        <span><b>쿠폰 적용 시 {won(Math.round((p.price * 0.9) / 100) * 100)}</b><br /><span className="meta">첫 구매 10% 쿠폰</span></span>
        <button onClick={() => toast('10% 쿠폰을 받았어요')}>쿠폰 받기</button>
      </div>
      <div className="rows">
        <span><b>배송</b>무료배송 · 오후 2시 전 주문 시 당일 발송</span>
        <span><b>적립</b>최대 {won(Math.round(p.price * 0.01))}</span>
      </div>
      <div className="opt">
        <b>색상 · {color}</b>
        <div className="sw">
          {p.colors.map((c, i) => <button key={c} aria-label={c} aria-pressed={S.color === i} style={{ background: COLORS[c] }} onClick={() => set({ color: i })} />)}
        </div>
        <b style={{ marginTop: 6 }}>사이즈</b>
        <div className="sz">
          {sizes.map((z, i) => <button key={z} aria-pressed={S.size === i} onClick={() => set({ size: i })}>{z}</button>)}
        </div>
      </div>
      {p.desc && <p style={{ padding: '0 16px', margin: '20px 0 0', whiteSpace: 'pre-line', fontSize: 15 }}>{p.desc}</p>}
      <div className="rv"><b>★★★★★</b><span>키 178 · L 구매 · 딱 맞아요</span>가볍고 핏이 예뻐요. 사진이랑 색감도 같아요.</div>
      <div className="sec"><h2>이 옷과 어울리는 아이템</h2><Grid list={match} /></div>
      <div className="buy">
        <HeartButton p={p} label="찜하기" />
        <button className="ghost" onClick={() => add(false)}>장바구니</button>
        <button className="cta" onClick={() => add(true)}>구매하기</button>
      </div>
    </>
  );
}

export function Look() {
  const { S, byId, addToCart, toast } = useApp();
  const l = LOOKS[S.look ?? 0];
  const items = l.items.map(byId).filter(Boolean);
  const sum = items.reduce((a, p) => a + p.price, 0);
  const addAll = () => { items.forEach((p) => addToCart(p.id, p.colors[0], 'L')); toast('코디 아이템을 모두 담았어요'); };
  return (
    <>
      <LookCard l={l} big style={{ width: 'auto', margin: 16, height: 320 }} />
      <div className="sec" style={{ marginTop: 8 }}>
        <h2>코디 아이템 {items.length}개<small>합계 {won(sum)}</small></h2>
        <Grid list={items} />
        <button className="cta" onClick={addAll} style={{ width: '100%', marginTop: 22 }}>코디 전체 장바구니 담기</button>
      </div>
    </>
  );
}

export function Likes() {
  const { S, byId, go } = useApp();
  const list = S.likes.map(byId).filter(Boolean);
  if (!list.length) {
    return (
      <Empty title="아직 찜한 상품이 없어요">하트를 눌러 마음에 드는 옷을 모아 보세요<button className="cta" onClick={() => go('home')}>둘러보기</button></Empty>
    );
  }
  return <div className="sec" style={{ marginTop: 16 }}><h2>찜한 상품<small>{list.length}개</small></h2><Grid list={list} /></div>;
}

export function My() {
  const { S, go, cartCount, backend, resetData, toast } = useApp();
  return (
    <>
      <div className="me">
        <i><Icon name="me" /></i>
        <div><b style={{ fontSize: 18 }}>보블 회원님</b><div className="meta">로그인하면 쿠폰과 적립금을 받을 수 있어요</div></div>
      </div>
      {backend?.canSell && (
        <button className="cta" onClick={() => go('seller')} style={{ margin: '0 16px 16px', width: 'calc(100% - 32px)' }}>판매자 센터 · 상품과 글 올리기</button>
      )}
      <div className="menu">
        <button onClick={() => go('likes')}>찜한 상품 <span className="meta">{S.likes.length}개 ›</span></button>
        <button onClick={() => go('cart')}>장바구니 <span className="meta">{cartCount}개 ›</span></button>
        <button onClick={() => toast('10% 쿠폰을 받았어요')}>쿠폰함 <span className="meta">›</span></button>
        <button onClick={resetData}>앱 데이터 초기화 <span className="meta">›</span></button>
      </div>
    </>
  );
}

export function Post() {
  const { S, posts, go } = useApp();
  const p = posts.find((x) => x.id === S.postId);
  if (!p) return <Empty>글을 찾을 수 없어요<button className="cta" onClick={() => go('home')}>홈으로</button></Empty>;
  return (
    <>
      {p.img && <img src={imgSrc(p.img)} alt="" style={{ width: '100%', display: 'block', maxHeight: 520, objectFit: 'cover' }} />}
      <div style={{ padding: '20px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="pk" style={{ alignSelf: 'flex-start' }}>{p.kind}</span>
        <h1 style={{ margin: 0, fontSize: 22, lineHeight: 1.35 }}>{p.title}</h1>
        <span className="meta">보블 · {fmtDate(p.createdAt)}</span>
        <p style={{ margin: '10px 0 0', whiteSpace: 'pre-line', fontSize: 16, lineHeight: 1.7 }}>{p.body}</p>
      </div>
    </>
  );
}

export { Empty };
