import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../AppContext.js';
import { CAT_SHAPE, COLORS, KINDS, SELL_SIZES, won, fmtDate } from '../data.js';
import { imgSrc } from '../backend.js';
import { Icon } from '../components/Art.jsx';
import { Empty } from './Shop.jsx';

const toggle = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
const num = (v) => parseInt(String(v || '').replace(/[^0-9]/g, ''), 10) || 0;

function PhotoField({ file, setFile }) {
  const { toast } = useApp();
  const url = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const pick = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!/^image\//.test(f.type)) { toast('사진 파일만 올릴 수 있어요'); return; }
    setFile(f);
  };
  return (
    <div className="up">
      <label className="upbox" htmlFor="file">
        {url ? <img src={url} alt="고른 사진 미리보기" /> : (
          <span><Icon name="photo" /><b>사진 고르기</b><span className="meta">눌러서 휴대폰 사진을 올려요</span></span>
        )}
      </label>
      <input id="file" type="file" accept="image/*" onChange={pick} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />
      {url && <button type="button" className="meta" onClick={() => setFile(null)} style={{ minHeight: 44, textDecoration: 'underline' }}>사진 빼기</button>}
    </div>
  );
}

function errMsg(x) {
  if (x?.code === 'unauthorized') return '판매자 비밀번호가 맞지 않아요. 마이 → 판매자 센터에서 다시 입력해 주세요.';
  if (x?.code === 'too_large') return '사진이 너무 커요. 다른 사진을 골라 주세요.';
  if (x?.code === 'quota_exceeded') return '저장 공간이 가득 찼어요. 예전 상품이나 글을 지워 주세요.';
  if (x?.code === 'unsupported_type') return String(x.message || '올릴 수 없는 파일이에요.');
  return '올리지 못했어요. 잠시 뒤 다시 해 주세요.';
}

function ProductForm({ onDone }) {
  const { backend, toast } = useApp();
  const [f, setF] = useState({ name: '', cat: '상의', orig: '', price: '', desc: '' });
  const [colors, setColors] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [file, setFile] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const bind = (k) => ({ id: 'sp_' + k, value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) });

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const orig = num(f.orig), price = num(f.price);
    if (!f.name.trim()) return setErr('상품 이름을 적어 주세요.');
    if (!price) return setErr('판매가를 숫자로 적어 주세요.');
    if (!colors.length) return setErr('색상을 하나 이상 골라 주세요.');
    if (!sizes.length) return setErr('사이즈를 하나 이상 골라 주세요.');
    setErr(''); setBusy(true);
    try {
      await backend.add('products', { name: f.name.trim(), cat: f.cat, orig: Math.max(orig, price), price, colors, sizes, desc: f.desc.trim() }, file);
      toast('상품을 올렸어요');
      onDone();
    } catch (x) { setErr(errMsg(x)); setBusy(false); }
  };

  return (
    <form className="form" style={{ padding: '0 16px 20px' }} noValidate onSubmit={submit}>
      <PhotoField file={file} setFile={setFile} />
      <label htmlFor="sp_name">상품 이름<input {...bind('name')} maxLength={40} placeholder="예) 오버핏 울 코트" /></label>
      <label htmlFor="sp_cat">카테고리<select {...bind('cat')}>{Object.keys(CAT_SHAPE).map((c) => <option key={c}>{c}</option>)}</select></label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 10 }}>
        <label htmlFor="sp_orig">정가 (원)<input {...bind('orig')} inputMode="numeric" placeholder="59000" /></label>
        <label htmlFor="sp_price">판매가 (원)<input {...bind('price')} inputMode="numeric" placeholder="39000" /></label>
      </div>
      <span className="lbl">색상</span>
      <div className="tg">
        {Object.keys(COLORS).map((c) => (
          <button key={c} type="button" aria-pressed={colors.includes(c)} onClick={() => setColors(toggle(colors, c))}><i style={{ background: COLORS[c] }} />{c}</button>
        ))}
      </div>
      <span className="lbl">사이즈</span>
      <div className="tg">
        {SELL_SIZES.map((z) => <button key={z} type="button" aria-pressed={sizes.includes(z)} onClick={() => setSizes(toggle(sizes, z))}>{z}</button>)}
      </div>
      <label htmlFor="sp_desc">상품 설명<textarea {...bind('desc')} rows={5} maxLength={1000} placeholder="소재, 핏, 추천 코디를 적어 주세요" /></label>
      <p className="meta" role="alert" style={{ color: 'var(--sale)', margin: 0 }}>{err}</p>
      <button className="cta" type="submit" disabled={busy}>{busy ? '올리는 중…' : '상품 올리기'}</button>
    </form>
  );
}

function PostForm({ onDone }) {
  const { backend, toast } = useApp();
  const [kind, setKind] = useState('공지');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [file, setFile] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!title.trim()) return setErr('제목을 적어 주세요.');
    if (!body.trim()) return setErr('내용을 적어 주세요.');
    setErr(''); setBusy(true);
    try {
      await backend.add('posts', { kind, title: title.trim(), body: body.trim() }, file);
      toast('글을 올렸어요');
      onDone();
    } catch (x) { setErr(errMsg(x)); setBusy(false); }
  };

  return (
    <form className="form" style={{ padding: '0 16px 20px' }} noValidate onSubmit={submit}>
      <span className="lbl">종류</span>
      <div className="tg">{KINDS.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{k}</button>)}</div>
      <label htmlFor="pt_title">제목<input id="pt_title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="예) 이번 주 신상 입고 안내" /></label>
      <label htmlFor="pt_body">내용<textarea id="pt_body" value={body} onChange={(e) => setBody(e.target.value)} rows={8} maxLength={3000} placeholder="손님에게 전할 내용을 적어 주세요" /></label>
      <span className="lbl">사진 (선택)</span>
      <PhotoField file={file} setFile={setFile} />
      <p className="meta" role="alert" style={{ color: 'var(--sale)', margin: 0 }}>{err}</p>
      <button className="cta" type="submit" disabled={busy}>{busy ? '올리는 중…' : '글 올리기'}</button>
    </form>
  );
}

function Mine() {
  const { userProducts, posts, backend, toast } = useApp();
  const [rm, setRm] = useState(null);
  const remove = async (path, item) => {
    const key = path + ':' + item.id;
    if (rm !== key) { setRm(key); return; }
    try { await backend.remove(path, item); toast('삭제했어요'); } catch { toast('삭제하지 못했어요'); }
    setRm(null);
  };
  const Row = ({ path, item, title, sub }) => (
    <div className="mrow">
      {item.img ? <img src={imgSrc(item.img)} alt="" /> : <i />}
      <span><b>{title}</b><span className="meta">{sub}</span></span>
      <button className="ghost" onClick={() => remove(path, item)} style={{ height: 44, padding: '0 12px', fontSize: 13, flex: 'none' }}>
        {rm === path + ':' + item.id ? '정말 삭제' : '삭제'}
      </button>
    </div>
  );
  return (
    <div style={{ padding: '0 16px 20px' }}>
      <div className="sec" style={{ padding: 0, marginTop: 18 }}>
        <h2>내 상품<small>{userProducts.length}개</small></h2>
        {userProducts.length ? userProducts.map((p) => (
          <Row key={p.dbid} path="products" item={{ id: p.dbid, img: p.img }} title={p.name} sub={`${p.cat} · ${won(p.price)}`} />
        )) : <p className="meta">아직 올린 상품이 없어요</p>}
      </div>
      <div className="sec" style={{ padding: 0 }}>
        <h2>내 글<small>{posts.length}개</small></h2>
        {posts.length ? posts.map((p) => (
          <Row key={p.id} path="posts" item={p} title={p.title} sub={`${p.kind} · ${fmtDate(p.createdAt)}`} />
        )) : <p className="meta">아직 쓴 글이 없어요</p>}
      </div>
      <p className="meta">기본으로 들어 있는 예시 상품 12개는 여기서 지울 수 없어요.{backend.kind === 'local' ? ' 올린 상품과 글은 이 기기에만 저장돼요.' : ''}</p>
    </div>
  );
}

const STABS = ['상품 올리기', '글 쓰기', '내 상품·글'];

// Cloudflare 사이트: 판매자 비밀번호를 확인한 뒤에만 올리기 화면을 보여 준다.
function SellerLogin({ onDone }) {
  const { backend, toast } = useApp();
  const [key, setKey] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!key.trim() || busy) return;
    setBusy(true); setErr('');
    try {
      if (await backend.login(key.trim())) { toast('판매자로 들어왔어요'); onDone(); }
      else setErr('비밀번호가 맞지 않아요.');
    } catch { setErr('연결하지 못했어요. 잠시 뒤 다시 해 주세요.'); }
    setBusy(false);
  };
  return (
    <form className="form" style={{ padding: '24px 16px' }} noValidate onSubmit={submit}>
      <b style={{ fontSize: 18 }}>판매자 비밀번호</b>
      <span className="meta">상품과 글은 판매자만 올릴 수 있어요. Cloudflare에 정해 둔 비밀번호를 넣어 주세요.</span>
      <label htmlFor="seller_key">비밀번호<input id="seller_key" type="password" autoComplete="current-password" value={key} onChange={(e) => setKey(e.target.value)} /></label>
      <p className="meta" role="alert" style={{ color: 'var(--sale)', margin: 0 }}>{err}</p>
      <button className="cta" type="submit" disabled={busy}>{busy ? '확인하는 중…' : '들어가기'}</button>
    </form>
  );
}

export default function Seller() {
  const { S, set, backend, go } = useApp();
  const [, bump] = useState(0);
  if (!backend || !backend.canSell) {
    return (
      <Empty title="판매자만 쓸 수 있어요">
        {!backend ? '연결하는 중이에요…' : '이 링크의 편집 권한이 있는 사람만 상품과 글을 올릴 수 있어요.'}
      </Empty>
    );
  }
  if (backend.kind === 'cloud' && !backend.sellReady) {
    return <Empty title="판매자 비밀번호가 아직 없어요">Cloudflare의 이 사이트 설정에서 ADMIN_KEY 비밀번호를 만들면 상품과 글을 올릴 수 있어요.</Empty>;
  }
  if (backend.kind === 'cloud' && !backend.hasKey()) return <SellerLogin onDone={() => bump((n) => n + 1)} />;
  const done = () => set({ stab: 2 });
  const logout = backend.kind === 'cloud'
    ? <button type="button" className="meta" onClick={() => { backend.logout(); go('my'); }} style={{ minHeight: 44, padding: '0 16px', textDecoration: 'underline' }}>판매자 로그아웃</button>
    : null;
  return (
    <>
      <div className="tabs" style={{ borderBottom: '1px solid var(--line)' }}>
        {STABS.map((t, i) => <button key={t} aria-pressed={S.stab === i} onClick={() => set({ stab: i })}>{t}</button>)}
      </div>
      {S.stab === 0 && <ProductForm onDone={done} />}
      {S.stab === 1 && <PostForm onDone={done} />}
      {S.stab === 2 && <Mine />}
      {logout}
    </>
  );
}
