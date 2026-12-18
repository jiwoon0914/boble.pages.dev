import { useRef, useState } from 'react';
import { useApp } from '../AppContext.js';
import { PAYS, won } from '../data.js';
import { Icon, Pic } from '../components/Art.jsx';
import { Empty } from './Shop.jsx';

const ORDER_ERR = {
  sold_out: '판매가 끝난 상품이 있어요. 장바구니에서 빼고 다시 주문해 주세요.',
  invalid_item: '고를 수 없는 색상·사이즈가 있어요. 장바구니를 확인해 주세요.',
  invalid_buyer: '받는 분, 연락처, 배송지를 정확히 입력해 주세요.',
  too_many: '주문이 너무 많아요. 잠시 뒤 다시 해 주세요.',
  offline: '인터넷 연결을 확인해 주세요.',
};

function useTotals() {
  const { S, byId } = useApp();
  const sel = S.cart.filter((c) => c.on && byId(c.id));
  const orig = sel.reduce((a, c) => a + byId(c.id).orig * c.qty, 0);
  const tot = sel.reduce((a, c) => a + byId(c.id).price * c.qty, 0);
  return { orig, tot, n: sel.reduce((a, c) => a + c.qty, 0) };
}

function SumBox() {
  const t = useTotals();
  return (
    <div className="sum">
      <div><span>상품 금액</span><span>{won(t.orig)}</span></div>
      <div><span>할인 금액</span><span style={{ color: 'var(--sale)' }}>-{won(t.orig - t.tot)}</span></div>
      <div><span>배송비</span><span>0원</span></div>
      <div className="t"><span>총 결제 금액</span><span>{won(t.tot)}</span></div>
    </div>
  );
}

function CartLine({ c, i }) {
  const { byId, openProduct, updateCart } = useApp();
  const p = byId(c.id);
  if (!p) return null;
  const patch = (fn) => updateCart((cart) => cart.map((x, k) => (k === i ? fn(x) : x)));
  return (
    <div className="ci">
      <label><input type="checkbox" checked={c.on} aria-label={`${p.name} 선택`} onChange={(e) => patch((x) => ({ ...x, on: e.target.checked }))} /></label>
      <button className="ph" style={{ background: p.bg }} aria-label={`${p.name} 보기`} onClick={() => openProduct(p.id)}><Pic p={p} color={c.color} /></button>
      <div className="bd2">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
          <span className="nm" style={{ color: 'var(--ink)', fontSize: 14 }}>{p.name}</span>
          <button className="x" aria-label={`${p.name} 삭제`} onClick={() => updateCart((cart) => cart.filter((_, k) => k !== i))}><Icon name="x" fill="none" /></button>
        </div>
        <span className="meta">{c.color} / {c.size}</span>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
          <div className="qty">
            <button aria-label="수량 줄이기" onClick={() => patch((x) => ({ ...x, qty: Math.max(1, x.qty - 1) }))}>−</button>
            <b>{c.qty}</b>
            <button aria-label="수량 늘리기" onClick={() => patch((x) => ({ ...x, qty: Math.min(9, x.qty + 1) }))}>+</button>
          </div>
          <b>{won(p.price * c.qty)}</b>
        </div>
      </div>
    </div>
  );
}

export function Cart() {
  const { S, go, nav } = useApp();
  const t = useTotals();
  if (!S.cart.length) {
    return <Empty title="장바구니가 비었어요">마음에 드는 옷을 담아 보세요<button className="cta" onClick={() => go('home')}>쇼핑하러 가기</button></Empty>;
  }
  return (
    <>
      <div style={{ padding: '0 16px' }}>
        <div className="free">보블은 1개만 사도 무료배송이에요</div>
        {S.cart.map((c, i) => <CartLine key={`${c.id}-${c.color}-${c.size}`} c={c} i={i} />)}
        <SumBox />
      </div>
      <div className="buy">
        <button className="cta" disabled={!t.n} style={t.n ? undefined : { opacity: 0.4 }} onClick={() => nav('checkout')}>
          {t.n ? `${won(t.tot)} 주문하기 (${t.n}개)` : '상품을 선택해 주세요'}
        </button>
      </div>
    </>
  );
}

export function Checkout() {
  const { S, set, byId, placeOrder, backend } = useApp();
  const t = useTotals();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const refs = { nm: useRef(null), ph: useRef(null), ad: useRef(null) };
  const field = (id) => ({ id, name: id, ref: refs[id], value: S.form[id] || '', onChange: (e) => set({ form: { ...S.form, [id]: e.target.value } }) });

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const miss = ['nm', 'ph', 'ad'].filter((k) => !(S.form[k] || '').trim());
    if (miss.length) { setErr('받는 분, 연락처, 배송지를 모두 입력해 주세요.'); refs[miss[0]].current.focus(); return; }
    if ((S.form.ph || '').replace(/[^0-9]/g, '').length < 9) { setErr('연락처를 정확히 입력해 주세요.'); refs.ph.current.focus(); return; }
    setBusy(true); setErr('');
    try { await placeOrder(t); }
    catch (x) { setErr(ORDER_ERR[x?.code] || '주문하지 못했어요. 잠시 뒤 다시 해 주세요.'); setBusy(false); }
  };

  return (
    <>
      <form id="of" style={{ padding: '0 16px' }} noValidate onSubmit={submit}>
        <div className="sec" style={{ padding: 0 }}>
          <h2>주문 상품 {t.n}개</h2>
          {S.cart.filter((c) => c.on).map((c) => (
            <div key={`${c.id}-${c.color}-${c.size}`} className="meta" style={{ padding: '4px 0' }}>{byId(c.id)?.name || ''} · {c.color}/{c.size} · {c.qty}개</div>
          ))}
        </div>
        <div className="form">
          <label htmlFor="nm">받는 분<input {...field('nm')} autoComplete="name" required placeholder="이름" /></label>
          <label htmlFor="ph">연락처<input {...field('ph')} type="tel" autoComplete="tel" required placeholder="010-0000-0000" /></label>
          <label htmlFor="ad">배송지<input {...field('ad')} autoComplete="street-address" required placeholder="주소" /></label>
          <span style={{ fontSize: 14, fontWeight: 700 }}>결제 수단</span>
          <div className="pay">
            {PAYS.map((p, i) => <button key={p} type="button" aria-pressed={S.pay === i} onClick={() => set({ pay: i })}>{p}</button>)}
          </div>
        </div>
        <SumBox />
        <p className="meta" role="alert" style={{ color: 'var(--sale)' }}>{err}</p>
        <p className="meta">{backend?.kind === 'cloud'
          ? '아직 실제 결제는 연결되지 않았어요. 주문만 접수되고 돈은 나가지 않아요. 입점 판매자 상품은 각 판매자가 보내 드려요.'
          : '아직 실제 결제는 연결되지 않은 시험용 화면이에요.'}</p>
      </form>
      <div className="buy"><button className="cta" form="of" type="submit" disabled={busy}>{busy ? '주문하는 중…' : `${won(t.tot)} 주문하기`}</button></div>
    </>
  );
}

export function Done() {
  const { S, go, nav } = useApp();
  const o = S.order;
  return (
    <div className="done">
      <span className="ok"><Icon name="check" /></span>
      <b style={{ fontSize: 21 }}>주문이 완료됐어요</b>
      <span className="meta">주문번호 {o.no}</span>
      <span className="meta">{won(o.tot)} · {o.n}개 상품</span>
      {o.saved && <button className="ghost" onClick={() => nav('orders')} style={{ marginTop: 14, width: '100%' }}>주문 내역 보기</button>}
      <button className="cta" onClick={() => go('home')} style={{ marginTop: o.saved ? 4 : 14, width: '100%' }}>쇼핑 계속하기</button>
    </div>
  );
}
