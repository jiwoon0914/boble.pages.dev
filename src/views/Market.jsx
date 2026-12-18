// 입점형 쇼핑몰 화면 (Cloudflare 사이트에서만 쓰임)
// - 판매자: 로그인 / 입점 신청 → 상품 올리기, 내 상품, 주문(발송 처리), 정산, 가게 정보
// - 관리자: 판매자 승인·정지·수수료, 모든 주문, 정산 완료 처리, 모든 상품, 소식·직영 상품, 기본 수수료
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../AppContext.js';
import { won, fmtDate } from '../data.js';
import { imgSrc } from '../backend.js';
import { Empty } from './Shop.jsx';
import { ProductForm, PostForm } from './Seller.jsx';

const STATUS = { new: '발송 전', shipped: '배송 중', done: '구매확정', cancel: '취소' };
const SELLER_STATUS = { pending: '승인 대기', active: '판매 중', paused: '정지' };
const COURIERS = ['CJ대한통운', '한진택배', '롯데택배', '우체국택배', '로젠택배', '경동택배', '기타'];

const MSG = {
  offline: '인터넷 연결을 확인해 주세요.',
  unauthorized: '다시 로그인해 주세요.',
  forbidden: '권한이 없어요.',
  not_active: '승인된 판매자만 할 수 있어요.',
  bad_login: '아이디 또는 비밀번호가 맞지 않아요.',
  locked: '비밀번호를 여러 번 틀려서 10분 동안 잠겼어요.',
  login_taken: '이미 쓰고 있는 아이디예요.',
  shop_taken: '이미 있는 가게 이름이에요.',
  too_many: '너무 자주 시도했어요. 잠시 뒤 다시 해 주세요.',
  need_tracking: '택배사와 송장번호를 넣어 주세요.',
  settled: '이미 정산이 끝난 주문이라 바꿀 수 없어요.',
  bad_rate: '수수료는 0에서 50 사이 숫자로 넣어 주세요.',
  no_database: '서버 저장소가 아직 준비되지 않았어요.',
};
const msg = (e) => MSG[e?.code] || '잠시 뒤 다시 해 주세요.';

// 서버에서 목록을 불러오는 작은 도우미
function useLoad(path) {
  const { backend } = useApp();
  const [state, setState] = useState({ data: null, err: '' });
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    backend.get(path).then(
      (data) => alive && setState({ data, err: '' }),
      (e) => alive && setState({ data: null, err: msg(e) }),
    );
    return () => { alive = false; };
  }, [backend, path, n]);
  return [state.data, useCallback(() => setN((x) => x + 1), []), state.err];
}

const Err = ({ children }) => <p className="meta" role="alert" style={{ color: 'var(--sale)', margin: 0 }}>{children}</p>;
const Pad = ({ children }) => <div style={{ padding: '0 16px 24px' }}>{children}</div>;
const Loading = ({ err, retry }) => (
  <Empty>{err ? <>{err}<button className="ghost" style={{ padding: '0 20px' }} onClick={retry}>다시 불러오기</button></> : '불러오는 중…'}</Empty>
);
const Pill = ({ tone, children }) => <span className={'pill ' + (tone || '')}>{children}</span>;
const pct = (r) => `${Number(r || 0).toLocaleString('ko-KR')}%`;

function Tabs({ list, value, onChange }) {
  return (
    <div className="tabs" style={{ borderBottom: '1px solid var(--line)' }}>
      {list.map((t, i) => <button key={t} aria-pressed={value === i} onClick={() => onChange(i)}>{t}</button>)}
    </div>
  );
}

// ---------------- 로그인 / 입점 신청 ----------------
function SellerLoginForm({ onIn }) {
  const { backend, toast } = useApp();
  const [f, setF] = useState({ login: '', pw: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!f.login.trim() || !f.pw) return setErr('아이디와 비밀번호를 넣어 주세요.');
    setBusy(true); setErr('');
    try { await backend.loginSeller(f.login.trim(), f.pw); toast('판매자로 들어왔어요'); onIn(); }
    catch (x) { setErr(msg(x)); setBusy(false); }
  };
  return (
    <form className="form" noValidate onSubmit={submit}>
      <label htmlFor="sl_id">아이디<input id="sl_id" autoComplete="username" autoCapitalize="none" value={f.login} onChange={(e) => setF({ ...f, login: e.target.value })} /></label>
      <label htmlFor="sl_pw">비밀번호<input id="sl_pw" type="password" autoComplete="current-password" value={f.pw} onChange={(e) => setF({ ...f, pw: e.target.value })} /></label>
      <Err>{err}</Err>
      <button className="cta" type="submit" disabled={busy}>{busy ? '확인하는 중…' : '로그인'}</button>
    </form>
  );
}

function ApplyForm({ onDone }) {
  const { backend } = useApp();
  const [f, setF] = useState({ shop: '', owner: '', phone: '', login: '', pw: '', pw2: '', bizno: '', bank: '', intro: '' });
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const bind = (k, extra = {}) => ({ id: 'ap_' + k, value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }), ...extra });
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!f.shop.trim() || !f.owner.trim()) return setErr('가게 이름과 대표자 이름을 넣어 주세요.');
    if (f.phone.replace(/[^0-9]/g, '').length < 9) return setErr('연락처를 정확히 넣어 주세요.');
    if (!/^[a-z0-9_]{4,20}$/.test(f.login.trim().toLowerCase())) return setErr('아이디는 영어 소문자·숫자·_ 로 4~20자예요.');
    if (f.pw.length < 8) return setErr('비밀번호는 8자 이상으로 해 주세요.');
    if (f.pw !== f.pw2) return setErr('비밀번호 확인이 달라요.');
    if (!agree) return setErr('입점 안내에 동의해 주세요.');
    setBusy(true); setErr('');
    try {
      const { pw2: _, ...rest } = f;
      await backend.apply({ ...rest, login: f.login.trim().toLowerCase(), agree: true });
      onDone(f.login.trim().toLowerCase());
    } catch (x) { setErr(msg(x)); setBusy(false); }
  };
  return (
    <form className="form" noValidate onSubmit={submit}>
      <label htmlFor="ap_shop">가게 이름<input {...bind('shop', { maxLength: 20, placeholder: '손님에게 보이는 이름' })} /></label>
      <label htmlFor="ap_owner">대표자 이름<input {...bind('owner', { maxLength: 20, autoComplete: 'name' })} /></label>
      <label htmlFor="ap_phone">연락처<input {...bind('phone', { type: 'tel', autoComplete: 'tel', placeholder: '010-0000-0000' })} /></label>
      <label htmlFor="ap_login">아이디<input {...bind('login', { maxLength: 20, autoCapitalize: 'none', autoComplete: 'username', placeholder: '영어 소문자·숫자 4~20자' })} /></label>
      <label htmlFor="ap_pw">비밀번호<input {...bind('pw', { type: 'password', autoComplete: 'new-password', placeholder: '8자 이상' })} /></label>
      <label htmlFor="ap_pw2">비밀번호 확인<input {...bind('pw2', { type: 'password', autoComplete: 'new-password' })} /></label>
      <label htmlFor="ap_bizno">사업자등록번호 (있으면)<input {...bind('bizno', { inputMode: 'numeric', placeholder: '000-00-00000' })} /></label>
      <label htmlFor="ap_bank">정산 받을 계좌 (은행·계좌번호·예금주)<input {...bind('bank', { maxLength: 60, placeholder: '예) 국민 123456-78-901234 홍길동' })} /></label>
      <label htmlFor="ap_intro">가게 소개<textarea {...bind('intro', { rows: 3, maxLength: 200, placeholder: '어떤 옷을 파는지 짧게 적어 주세요' })} /></label>
      <label htmlFor="ap_agree" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, fontWeight: 400, fontSize: 14 }}>
        <input id="ap_agree" type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ width: 22, height: 22, flex: 'none', marginTop: 1 }} />
        <span>보블 관리자가 확인한 뒤 판매를 시작할 수 있고, 팔린 금액에서 정해진 수수료를 뺀 금액을 정산받는 데 동의해요. 상품 정보와 배송·교환·환불의 책임은 판매자에게 있어요.</span>
      </label>
      <Err>{err}</Err>
      <button className="cta" type="submit" disabled={busy}>{busy ? '보내는 중…' : '판매자 가입 신청하기'}</button>
    </form>
  );
}

function AdminLoginForm({ onIn }) {
  const { backend, toast } = useApp();
  const [key, setKey] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!key.trim() || busy) return;
    setBusy(true); setErr('');
    try {
      if (await backend.loginAdmin(key.trim())) { toast('관리자로 들어왔어요'); onIn(); return; }
      setErr('비밀번호가 맞지 않아요.');
    } catch (x) { setErr(msg(x)); }
    setBusy(false);
  };
  return (
    <form className="form" noValidate onSubmit={submit}>
      <span className="meta">Cloudflare에 ADMIN_KEY로 정해 둔 관리자 비밀번호를 넣어 주세요.</span>
      <label htmlFor="seller_key">관리자 비밀번호<input id="seller_key" type="password" autoComplete="current-password" value={key} onChange={(e) => setKey(e.target.value)} /></label>
      <Err>{err}</Err>
      <button className="cta" type="submit" disabled={busy}>{busy ? '확인하는 중…' : '관리자로 들어가기'}</button>
    </form>
  );
}

function Gate({ onIn }) {
  const [tab, setTab] = useState(0); // 0: 판매자 가입(입점 신청) · 1: 로그인
  const [applied, setApplied] = useState('');
  const [admin, setAdmin] = useState(false);
  if (admin) {
    return (
      <Pad>
        <h2 style={{ fontSize: 20, margin: '22px 0 0' }}>관리자</h2>
        <AdminLoginForm onIn={onIn} />
        <button className="meta" style={{ minHeight: 44, textDecoration: 'underline', marginTop: 8 }} onClick={() => setAdmin(false)}>판매자 로그인으로 돌아가기</button>
      </Pad>
    );
  }
  return (
    <>
      <div style={{ padding: '22px 16px 6px' }}>
        <b style={{ fontSize: 20 }}>보블에서 판매해 보세요</b>
        <p className="meta" style={{ margin: '6px 0 0', fontSize: 14 }}>판매자로 가입하면 보블이 확인한 뒤 판매를 열어 드려요. 상품을 올리고, 주문을 받고, 정산 내역까지 여기서 볼 수 있어요. 이미 가입했다면 "로그인"을 눌러요.</p>
      </div>
      <Tabs list={['판매자 가입하기', '로그인']} value={tab} onChange={setTab} />
      <Pad>
        {applied && tab === 1 && <p className="note">가입 신청을 받았어요. 보블이 승인하면 아이디 <b>{applied}</b>로 로그인해서 판매를 시작할 수 있어요.</p>}
        {tab === 1 ? (
          <>
            <SellerLoginForm onIn={onIn} />
            {!applied && <p className="meta" style={{ fontSize: 14, marginTop: 14 }}>아직 판매자 계정이 없나요? <button className="meta" style={{ fontSize: 14, minHeight: 44, textDecoration: 'underline', color: 'var(--ink)', fontWeight: 700 }} onClick={() => setTab(0)}>판매자 가입하기</button></p>}
          </>
        ) : (
          <>
            <p className="note">물건을 사기만 할 거라면 가입하지 않아도 돼요. 이 화면은 보블에 옷을 팔고 싶은 판매자용이에요.</p>
            <ApplyForm onDone={(id) => { setApplied(id); setTab(1); }} />
          </>
        )}
        <button className="meta" style={{ minHeight: 44, textDecoration: 'underline', marginTop: 14 }} onClick={() => setAdmin(true)}>보블 관리자로 들어가기</button>
      </Pad>
    </>
  );
}

// ---------------- 상품 목록 ----------------
function ProductList({ admin }) {
  const { backend, toast } = useApp();
  const [list, reload, err] = useLoad('manage/products');
  const [rm, setRm] = useState('');
  if (!list) return <Loading err={err} retry={reload} />;
  const remove = async (p) => {
    if (rm !== p.id) { setRm(p.id); return; }
    try { await backend.remove('products', p); toast('삭제했어요'); reload(); } catch (x) { toast(msg(x)); }
    setRm('');
  };
  return (
    <Pad>
      <div className="sec" style={{ padding: 0, marginTop: 18 }}>
        <h2>{admin ? '모든 판매자 상품' : '내 상품'}<small>{list.length}개</small></h2>
        {list.length ? list.map((p) => (
          <div className="mrow" key={p.id}>
            {p.img ? <img src={imgSrc(p.img)} alt="" /> : <i />}
            <span>
              <b>{p.name}</b>
              <span className="meta">{admin ? `${p.shop || '보블'} · ` : ''}{p.cat} · {won(p.price)}{p.hidden ? ' · 손님에게 숨김' : ''}</span>
            </span>
            <button className="ghost sm" onClick={() => remove(p)}>{rm === p.id ? '정말 삭제' : '삭제'}</button>
          </div>
        )) : <p className="meta">아직 올린 상품이 없어요</p>}
      </div>
      {admin && <p className="meta">기본으로 들어 있는 예시 상품 12개는 여기서 지울 수 없어요.</p>}
    </Pad>
  );
}

// ---------------- 주문 ----------------
function ShipForm({ line, onSave }) {
  const [courier, setCourier] = useState(line.courier || COURIERS[0]);
  const [tracking, setTracking] = useState(line.tracking || '');
  return (
    <form className="form" style={{ marginTop: 8 }} noValidate onSubmit={(e) => { e.preventDefault(); onSave({ status: 'shipped', courier, tracking: tracking.trim() }); }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.3fr)', gap: 8 }}>
        <label htmlFor={'cr' + line.id}>택배사<select id={'cr' + line.id} value={courier} onChange={(e) => setCourier(e.target.value)}>{COURIERS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label htmlFor={'tk' + line.id}>송장번호<input id={'tk' + line.id} inputMode="numeric" value={tracking} onChange={(e) => setTracking(e.target.value)} maxLength={30} /></label>
      </div>
      <button className="cta" type="submit" style={{ height: 46 }}>발송 처리</button>
    </form>
  );
}

function OrderCard({ l, admin, onChange }) {
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState('');
  const act = (patch) => {
    if (patch.status === 'cancel' && sure !== 'cancel') { setSure('cancel'); return; }
    setSure('');
    onChange(l, patch).then((ok) => ok && setOpen(false));
  };
  const tone = { new: 'warn', shipped: 'info', done: 'ok', cancel: 'mute' }[l.status];
  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
        <span className="meta">{fmtDate(l.orderedAt)} · {l.no}</span>
        <span style={{ display: 'flex', gap: 4 }}>{l.settledAt && <Pill tone="ok">정산 완료</Pill>}<Pill tone={tone}>{STATUS[l.status]}</Pill></span>
      </div>
      <b style={{ display: 'block', marginTop: 4 }}>{l.name}</b>
      <span className="meta">{admin ? `${l.shop} · ` : ''}{l.color} / {l.size} · {l.qty}개 · {won(l.price * l.qty)}{l.rate ? ` · 수수료 ${won(l.fee)}` : ''}</span>
      <div className="ship">
        <span><b>받는 분</b>{l.buyer.name} · {l.buyer.phone}</span>
        <span><b>주소</b>{l.buyer.addr}</span>
        {l.tracking && <span><b>송장</b>{l.courier} {l.tracking}</span>}
      </div>
      {!l.settledAt && (
        <div className="acts">
          {l.status === 'new' && <button className="ghost sm" onClick={() => setOpen(!open)}>{open ? '닫기' : '발송 처리'}</button>}
          {l.status === 'shipped' && <button className="ghost sm" onClick={() => setOpen(!open)}>{open ? '닫기' : '송장 고치기'}</button>}
          {admin && l.status === 'shipped' && <button className="ghost sm" onClick={() => act({ status: 'done' })}>구매확정 처리</button>}
          {(l.status === 'new' || (admin && l.status === 'shipped')) && (
            <button className="ghost sm" onClick={() => act({ status: 'cancel' })}>{sure === 'cancel' ? '정말 취소' : '주문 취소'}</button>
          )}
          {admin && (l.status === 'cancel' || l.status === 'done') && <button className="ghost sm" onClick={() => act({ status: 'new' })}>발송 전으로 되돌리기</button>}
        </div>
      )}
      {open && <ShipForm line={l} onSave={act} />}
    </div>
  );
}

function OrderList({ admin }) {
  const { backend, toast } = useApp();
  const [list, reload, err] = useLoad('manage/orders');
  const [filter, setFilter] = useState('new');
  if (!list) return <Loading err={err} retry={reload} />;
  const change = async (l, patch) => {
    try { await backend.send('PATCH', `manage/lines/${l.id}`, patch); toast('바꿨어요'); reload(); return true; }
    catch (x) { toast(msg(x)); return false; }
  };
  const counts = Object.fromEntries(Object.keys(STATUS).map((k) => [k, list.filter((l) => l.status === k).length]));
  const shown = filter === 'all' ? list : list.filter((l) => l.status === filter);
  return (
    <>
      <div className="chips">
        {[...Object.keys(STATUS), 'all'].map((k) => (
          <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}
            style={filter === k ? { background: 'var(--btn)', color: 'var(--btnInk)' } : undefined}>
            {k === 'all' ? `전체 ${list.length}` : `${STATUS[k]} ${counts[k]}`}
          </button>
        ))}
      </div>
      <Pad>
        {filter === 'new' && counts.new > 0 && <p className="note">발송 전 주문이 {counts.new}개 있어요. 상품을 보내고 송장번호를 넣어 주세요.</p>}
        {shown.length ? shown.map((l) => <OrderCard key={l.id} l={l} admin={admin} onChange={change} />) : <p className="meta" style={{ marginTop: 18 }}>해당하는 주문이 없어요</p>}
        <button className="ghost" style={{ width: '100%', marginTop: 16 }} onClick={reload}>새로고침</button>
      </Pad>
    </>
  );
}

// ---------------- 정산 ----------------
const BUCKETS = [
  ['open', '발송 전', '아직 보내지 않은 주문'],
  ['shipping', '배송 중', '구매확정 또는 발송 7일 뒤 정산 예정으로 넘어가요'],
  ['due', '정산 예정', '보블이 판매자 계좌로 보내 줄 금액'],
  ['paid', '정산 완료', '이미 보내 드린 금액'],
];

function Money({ b }) {
  if (!b) return <span className="meta">0원</span>;
  return (
    <span className="money">
      <span>판매 {won(b.gross)} · {b.n}건</span>
      <span>수수료 −{won(b.fee)}</span>
      <b>{won(b.payout)}</b>
    </span>
  );
}

function SellerSettle({ me }) {
  const [s, reload, err] = useLoad('manage/settle');
  if (!s) return <Loading err={err} retry={reload} />;
  return (
    <Pad>
      <p className="note" style={{ marginTop: 18 }}>
        지금 수수료는 <b>{pct(me.seller.rate ?? me.baseRate)}</b>예요. 주문마다 주문한 때의 수수료가 적용돼요.
      </p>
      {BUCKETS.map(([k, t, d]) => (
        <div className="card" key={k}>
          <b>{t}</b><span className="meta" style={{ display: 'block' }}>{d}</span>
          <Money b={s[k]} />
        </div>
      ))}
      <p className="meta">정산 계좌: {me.seller.bank || '아직 없어요 (가게 정보에서 넣어 주세요)'}</p>
    </Pad>
  );
}

function AdminSettle() {
  const { backend, toast } = useApp();
  const [sum, reload, err] = useLoad('manage/settle');
  const [sellers, reload2, err2] = useLoad('admin/sellers');
  const [sure, setSure] = useState('');
  if (!sum || !sellers) return <Loading err={err || err2} retry={() => { reload(); reload2(); }} />;
  const rows = [{ id: '', shop: '보블 직영', bank: '' }, ...sellers].filter((s) => sum[s.id]);
  const pay = async (s) => {
    if (sure !== s.id) { setSure(s.id); return; }
    setSure('');
    try {
      const r = await backend.send('POST', `admin/settle/${s.id || '_'}`);
      toast(`${r.count}건을 정산 완료로 바꿨어요`); reload();
    } catch (x) { toast(msg(x)); }
  };
  const total = (k, f) => rows.reduce((a, s) => a + (sum[s.id][k]?.[f] || 0), 0);
  return (
    <Pad>
      <div className="card" style={{ marginTop: 18 }}>
        <b>보블 수수료 수입</b>
        <span className="meta" style={{ display: 'block' }}>정산 예정 {won(total('due', 'fee'))} · 정산 완료 {won(total('paid', 'fee'))}</span>
      </div>
      {rows.length ? rows.map((s) => {
        const x = sum[s.id];
        return (
          <div className="card" key={s.id || '_'}>
            <b>{s.shop}</b>
            {s.id && <span className="meta" style={{ display: 'block' }}>계좌: {s.bank || '없음'}</span>}
            <div className="ship">
              <span><b>배송 중</b>{won(x.shipping?.payout || 0)}</span>
              <span><b>정산 예정</b>{won(x.due?.payout || 0)} (수수료 {won(x.due?.fee || 0)})</span>
              <span><b>정산 완료</b>{won(x.paid?.payout || 0)}</span>
            </div>
            {x.due?.n > 0 && (
              <div className="acts">
                <button className="ghost sm" onClick={() => pay(s)}>{sure === s.id ? `${won(x.due.payout)} 보냈어요` : '정산 완료 처리'}</button>
              </div>
            )}
          </div>
        );
      }) : <p className="meta">아직 주문이 없어요</p>}
      <p className="meta">정산은 판매자 계좌로 직접 돈을 보낸 뒤 "정산 완료 처리"를 눌러 기록해요. 발송 후 손님이 구매확정하거나 7일이 지난 주문만 정산 예정에 들어가요.</p>
    </Pad>
  );
}

// ---------------- 판매자 관리 (관리자) ----------------
function SellerCard({ s, base, onSave }) {
  const [rate, setRate] = useState(s.rate === null ? '' : String(s.rate));
  const tone = { pending: 'warn', active: 'ok', paused: 'mute' }[s.status];
  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
        <b>{s.shop}</b><Pill tone={tone}>{SELLER_STATUS[s.status]}</Pill>
      </div>
      <div className="ship">
        <span><b>대표</b>{s.owner} · {s.phone}</span>
        <span><b>아이디</b>{s.login} · 신청 {fmtDate(s.createdAt)} · 상품 {s.products}개</span>
        {s.bizno && <span><b>사업자</b>{s.bizno}</span>}
        <span><b>계좌</b>{s.bank || '없음'}</span>
        {s.intro && <span><b>소개</b>{s.intro}</span>}
      </div>
      <form className="form" style={{ marginTop: 8 }} noValidate onSubmit={(e) => { e.preventDefault(); onSave(s, { rate: rate.trim() === '' ? null : Number(rate) }); }}>
        <label htmlFor={'rt' + s.id}>이 판매자 수수료 (%) — 비우면 기본 {pct(base)}
          <span style={{ display: 'flex', gap: 8 }}>
            <input id={'rt' + s.id} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder={String(base)} style={{ flex: 1 }} />
            <button className="ghost sm" type="submit">저장</button>
          </span>
        </label>
      </form>
      <div className="acts">
        {s.status === 'pending' && <button className="cta sm" onClick={() => onSave(s, { status: 'active' })}>승인하기</button>}
        {s.status === 'active' && <button className="ghost sm" onClick={() => onSave(s, { status: 'paused' })}>판매 정지</button>}
        {s.status === 'paused' && <button className="ghost sm" onClick={() => onSave(s, { status: 'active' })}>판매 다시 열기</button>}
      </div>
    </div>
  );
}

function SellerAdmin({ base }) {
  const { backend, toast } = useApp();
  const [list, reload, err] = useLoad('admin/sellers');
  if (!list) return <Loading err={err} retry={reload} />;
  const save = async (s, patch) => {
    try { await backend.send('PATCH', `admin/sellers/${s.id}`, patch); toast('저장했어요'); reload(); backend.refresh('products'); }
    catch (x) { toast(msg(x)); }
  };
  const pending = list.filter((s) => s.status === 'pending');
  const others = list.filter((s) => s.status !== 'pending');
  return (
    <Pad>
      <div className="sec" style={{ padding: 0, marginTop: 18 }}>
        <h2>입점 신청<small>{pending.length}건</small></h2>
        {pending.length ? pending.map((s) => <SellerCard key={s.id} s={s} base={base} onSave={save} />) : <p className="meta">새 신청이 없어요</p>}
      </div>
      <div className="sec" style={{ padding: 0 }}>
        <h2>판매자<small>{others.length}곳</small></h2>
        {others.length ? others.map((s) => <SellerCard key={s.id} s={s} base={base} onSave={save} />) : <p className="meta">아직 승인한 판매자가 없어요</p>}
      </div>
      <p className="meta">정지하면 그 판매자의 상품이 손님에게 안 보이고, 새 상품도 못 올려요. 이미 받은 주문의 발송과 정산은 계속할 수 있어요.</p>
    </Pad>
  );
}

function Settings({ base, onSaved }) {
  const { backend, toast } = useApp();
  const [rate, setRate] = useState(String(base));
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    try { const r = await backend.send('PUT', 'admin/settings', { rate: Number(rate) }); toast(`기본 수수료를 ${pct(r.rate)}로 바꿨어요`); setErr(''); onSaved(); }
    catch (x) { setErr(msg(x)); }
  };
  return (
    <Pad>
      <form className="form" noValidate onSubmit={submit} style={{ marginTop: 22 }}>
        <label htmlFor="base_rate">기본 수수료 (%)<input id="base_rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} /></label>
        <span className="meta">지금 {pct(base)}. 바꾸면 그 뒤에 들어오는 주문부터 적용되고, 이미 받은 주문은 그때 수수료 그대로예요. 판매자마다 따로 정하려면 "판매자" 탭에서 바꿔요.</span>
        <Err>{err}</Err>
        <button className="cta" type="submit">저장</button>
      </form>
    </Pad>
  );
}

function PostsAdmin() {
  const { posts, backend, toast, set } = useApp();
  const [mode, setMode] = useState(0);
  const [rm, setRm] = useState('');
  const remove = async (p) => {
    if (rm !== p.id) { setRm(p.id); return; }
    try { await backend.remove('posts', p); toast('삭제했어요'); } catch (x) { toast(msg(x)); }
    setRm('');
  };
  return (
    <>
      <div className="chips">
        {['직영 상품 올리기', '소식 쓰기', `소식 목록 ${posts.length}`].map((t, i) => (
          <button key={t} aria-pressed={mode === i} onClick={() => setMode(i)} style={mode === i ? { background: 'var(--btn)', color: 'var(--btnInk)' } : undefined}>{t}</button>
        ))}
      </div>
      {mode === 0 && <ProductForm onDone={() => set({ stab: 3 })} />}
      {mode === 1 && <PostForm onDone={() => setMode(2)} />}
      {mode === 2 && (
        <Pad>
          {posts.length ? posts.map((p) => (
            <div className="mrow" key={p.id}>
              {p.img ? <img src={imgSrc(p.img)} alt="" /> : <i />}
              <span><b>{p.title}</b><span className="meta">{p.kind} · {fmtDate(p.createdAt)}</span></span>
              <button className="ghost sm" onClick={() => remove(p)}>{rm === p.id ? '정말 삭제' : '삭제'}</button>
            </div>
          )) : <p className="meta" style={{ marginTop: 18 }}>아직 쓴 소식이 없어요</p>}
        </Pad>
      )}
    </>
  );
}

// ---------------- 판매자 가게 정보 ----------------
function Profile({ me, onSaved }) {
  const { backend, toast } = useApp();
  const s = me.seller;
  const [f, setF] = useState({ phone: s.phone, bank: s.bank, intro: s.intro });
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    try { await backend.send('PATCH', 'me', f); toast('저장했어요'); setErr(''); onSaved(); }
    catch (x) { setErr(x.code === 'invalid' ? '연락처를 정확히 넣어 주세요.' : msg(x)); }
  };
  const bind = (k) => ({ id: 'pf_' + k, value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  return (
    <Pad>
      <div className="card" style={{ marginTop: 18 }}>
        <b>{s.shop}</b>
        <div className="ship">
          <span><b>대표</b>{s.owner}</span>
          <span><b>아이디</b>{s.login}</span>
          {s.bizno && <span><b>사업자</b>{s.bizno}</span>}
          <span><b>수수료</b>{pct(s.rate ?? me.baseRate)}</span>
        </div>
      </div>
      <form className="form" noValidate onSubmit={submit}>
        <label htmlFor="pf_phone">연락처<input {...bind('phone')} type="tel" /></label>
        <label htmlFor="pf_bank">정산 받을 계좌<input {...bind('bank')} maxLength={60} /></label>
        <label htmlFor="pf_intro">가게 소개<textarea {...bind('intro')} rows={3} maxLength={200} /></label>
        <Err>{err}</Err>
        <button className="cta" type="submit">저장</button>
      </form>
      <p className="meta">가게 이름이나 대표자를 바꾸려면 보블 관리자에게 알려 주세요.</p>
    </Pad>
  );
}

// ---------------- 화면 틀 ----------------
const SELLER_TABS = ['주문', '상품 올리기', '내 상품', '정산', '가게 정보'];
const ADMIN_TABS = ['판매자', '주문', '정산', '상품', '소식·직영', '설정'];

export default function Market() {
  const { S, set, backend, go } = useApp();
  const [me, setMe] = useState(null);
  const [err, setErr] = useState('');
  const [n, setN] = useState(0);
  const hasSession = !!backend.session();
  const again = useCallback(() => setN((x) => x + 1), []);

  useEffect(() => {
    if (!hasSession) return;
    let alive = true;
    backend.get('me').then(
      (m) => alive && (setMe(m), setErr('')),
      (e) => {
        if (!alive) return;
        if (e.code === 'unauthorized') { backend.forget(); setMe(null); setN((x) => x + 1); }
        else setErr(msg(e));
      },
    );
    return () => { alive = false; };
  }, [backend, hasSession, n, S.stab]); // 탭을 바꿀 때마다 수수료·승인 상태를 새로 받는다

  const logout = async () => { await backend.logout(); setMe(null); set({ stab: 0 }); go('my'); };
  const out = <button type="button" className="meta" onClick={logout} style={{ minHeight: 44, padding: '0 16px', textDecoration: 'underline' }}>로그아웃</button>;

  if (!hasSession) return <Gate onIn={() => { set({ stab: 0 }); again(); }} />;
  if (!me) return <>{err ? <Loading err={err} retry={again} /> : <Loading />}{out}</>;

  const tab = Math.min(S.stab || 0, (me.role === 'admin' ? ADMIN_TABS : SELLER_TABS).length - 1);
  const pick = (i) => set({ stab: i });

  if (me.role === 'admin') {
    return (
      <>
        <div className="who">관리자 · 기본 수수료 {pct(me.rate)}</div>
        <Tabs list={ADMIN_TABS} value={tab} onChange={pick} />
        {tab === 0 && <SellerAdmin base={me.rate} />}
        {tab === 1 && <OrderList admin />}
        {tab === 2 && <AdminSettle />}
        {tab === 3 && <ProductList admin />}
        {tab === 4 && <PostsAdmin />}
        {tab === 5 && <Settings base={me.rate} onSaved={again} />}
        {out}
      </>
    );
  }

  const s = me.seller;
  if (s.status === 'pending') {
    return (
      <>
        <Empty title="입점 심사 중이에요">{s.shop}의 신청을 받았어요. 보블이 확인하고 승인하면 상품을 올릴 수 있어요.<button className="ghost" style={{ padding: '0 20px' }} onClick={again}>다시 확인하기</button></Empty>
        {out}
      </>
    );
  }
  return (
    <>
      <div className="who">{s.shop} · 수수료 {pct(s.rate ?? me.baseRate)}</div>
      {s.status === 'paused' && <p className="note" style={{ margin: '10px 16px 0' }}>판매가 잠시 멈춰 있어요. 손님에게 상품이 안 보이고 새 상품도 못 올려요. 받은 주문의 발송은 계속해 주세요.</p>}
      <Tabs list={SELLER_TABS} value={tab} onChange={pick} />
      {tab === 0 && <OrderList />}
      {tab === 1 && (s.status === 'active' ? <ProductForm onDone={() => pick(2)} /> : <Empty>판매가 정지된 동안에는 상품을 올릴 수 없어요.</Empty>)}
      {tab === 2 && <ProductList />}
      {tab === 3 && <SellerSettle me={me} />}
      {tab === 4 && <Profile me={me} onSaved={again} />}
      {out}
    </>
  );
}
