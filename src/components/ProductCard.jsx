import { useApp } from '../AppContext.js';
import { won, off } from '../data.js';
import { Icon, Pic } from './Art.jsx';

export function HeartButton({ p, className = 'heart', label }) {
  const { S, toggleLike } = useApp();
  const liked = S.likes.includes(String(p.id));
  return (
    <button className={className} aria-pressed={liked} aria-label={label || `${p.name} 찜하기`} onClick={() => toggleLike(p.id)}>
      <Icon name="heart" />
    </button>
  );
}

export default function ProductCard({ p }) {
  const { openProduct } = useApp();
  return (
    <div className="pc">
      <div className="ph" style={{ background: p.bg }}>
        <Pic p={p} color={p.colors[0]} />
        {p.badge && <span className="bd">{p.badge}</span>}
        <HeartButton p={p} />
      </div>
      <button className="pc" onClick={() => openProduct(p.id)}>
        <span className="br">{p.sellerId ? p.shop : '보블 스탠다드'}</span>
        <span className="nm">{p.name}</span>
        <span className="pr"><em>{off(p)}</em>{won(p.price)}</span>
        <span className="meta">무료배송 · {p.rv ? '리뷰 ' + p.rv.toLocaleString() : '새 상품'}</span>
      </button>
    </div>
  );
}

export function Grid({ list }) {
  return <div className="grid">{list.map((p) => <ProductCard key={p.id} p={p} />)}</div>;
}
