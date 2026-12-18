import { SHAPES, COLORS } from '../data.js';
import { imgSrc } from '../backend.js';

const ICONS = {
  home: <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  look: <path d="M9 4l3 2 3-2 5 3-2 4-2-1v10H8V10l-2 1-2-4z" />,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  me: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
  cart: <><path d="M5 8h14l-1 12H6L5 8z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>,
  back: <path d="M15 5l-7 7 7 7" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 12l5 5 9-10" />,
  photo: <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 16l-5-5-9 8" /></>,
};

export function Icon({ name, fill }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill={fill}>{ICONS[name]}</svg>;
}

export function Garment({ shape, fill, className = 'g', stroke = '#222', strokeWidth = 1.6 }) {
  return (
    <svg className={className || undefined} viewBox="0 0 100 100" aria-hidden="true">
      <path d={SHAPES[shape]} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </svg>
  );
}

// 상품 사진: 판매자가 올린 사진이 있으면 사진, 없으면 옷 일러스트
export function Pic({ p, color }) {
  const src = imgSrc(p.img);
  if (src) return <img className="cover" src={src} alt="" />;
  return <Garment shape={p.shape} fill={COLORS[color] || '#cfcac0'} />;
}
