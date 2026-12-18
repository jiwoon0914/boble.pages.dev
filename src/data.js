export const SHAPES = {
  top: 'M30 22 L44 14 Q50 20 56 14 L70 22 L84 40 L73 46 L68 38 L68 88 L32 88 L32 38 L27 46 L16 40 Z',
  outer: 'M28 20 L44 12 L50 22 L56 12 L72 20 L84 44 L74 48 L70 40 L70 92 L30 92 L30 40 L26 48 L16 44 Z M50 22 L50 92 M30 52 H70 M30 70 H70',
  coat: 'M28 18 L44 12 L50 30 L56 12 L72 18 L82 48 L72 50 L70 42 L70 94 L30 94 L30 42 L28 50 L18 48 Z M50 30 L50 94 M44 12 L40 34 L50 30 M56 12 L60 34 L50 30',
  hood: 'M36 20 Q50 2 64 20 L72 24 L84 42 L73 48 L68 40 L68 88 L32 88 L32 40 L27 48 L16 42 L28 24 Z M42 22 Q50 34 58 22 M40 64 H60 V78 H40 Z',
  shirt: 'M30 20 L42 14 L50 24 L58 14 L70 20 L84 42 L74 46 L68 38 L68 90 L32 90 L32 38 L26 46 L16 42 Z M50 24 L50 90 M42 14 L46 26 L50 24 L54 26 L58 14',
  pants: 'M32 10 H68 L74 92 H57 L50 38 L43 92 H26 Z M32 18 H68',
  shoes: 'M12 64 Q14 46 28 48 L46 56 Q60 50 72 58 L88 64 Q92 74 84 76 H16 Q10 74 12 64 Z M14 70 H88',
  bag: 'M24 36 H76 L80 90 H20 Z M38 36 Q38 16 50 16 Q62 16 62 36 M36 54 H64',
  cap: 'M20 64 Q20 30 50 28 Q80 30 80 64 Z M80 64 Q94 66 96 72 H20 V64 M50 28 V64',
};

export const COLORS = {
  블랙: '#1e1e1e', 크림: '#e9e2d2', 네이비: '#2b3a55', 차콜: '#4a4a4a', 베이지: '#c9b79c',
  그레이: '#9a9a9a', 화이트: '#f4f4f4', 카키: '#6b6b47', 브라운: '#6a4a35', 블루: '#5b7fb5',
};

export const PRODUCTS = [
  { id: 1, cat: '아우터', shape: 'outer', name: '오버핏 숏 패딩 점퍼', orig: 101000, price: 69000, colors: ['블랙', '크림', '네이비'], bg: '#e4e1db', badge: 'BEST', rv: 1204, star: 4.8, isNew: false },
  { id: 2, cat: '아우터', shape: 'coat', name: '울 블렌드 싱글 코트', orig: 119000, price: 89000, colors: ['차콜', '베이지', '블랙'], bg: '#d9dde3', badge: 'BEST', rv: 842, star: 4.7, isNew: false },
  { id: 3, cat: '니트', shape: 'top', name: '라운드넥 램스울 니트', orig: 49900, price: 29900, colors: ['크림', '그레이', '네이비'], bg: '#e9e4da', badge: 'N', rv: 2310, star: 4.8, isNew: true },
  { id: 4, cat: '바지', shape: 'pants', name: '원턱 와이드 슬랙스', orig: 43800, price: 35900, colors: ['차콜', '베이지', '블랙'], bg: '#dde2da', badge: 'BEST', rv: 3015, star: 4.9, isNew: false },
  { id: 5, cat: '상의', shape: 'hood', name: '헤비 코튼 후드 티셔츠', orig: 42900, price: 27900, colors: ['그레이', '블랙', '카키'], bg: '#e3dee4', badge: 'N', rv: 976, star: 4.6, isNew: true },
  { id: 6, cat: '셔츠', shape: 'shirt', name: '옥스포드 버튼다운 셔츠', orig: 31900, price: 24900, colors: ['블루', '화이트', '베이지'], bg: '#d8dde4', badge: '', rv: 1588, star: 4.7, isNew: false },
  { id: 7, cat: '신발', shape: 'shoes', name: '스웨이드 더비 슈즈', orig: 69000, price: 59000, colors: ['브라운', '블랙'], bg: '#e6e1d6', badge: 'N', rv: 411, star: 4.5, isNew: true },
  { id: 8, cat: '가방', shape: 'bag', name: '나일론 데일리 백팩', orig: 57000, price: 39900, colors: ['블랙', '카키'], bg: '#dce0e6', badge: '', rv: 730, star: 4.6, isNew: false },
  { id: 9, cat: '바지', shape: 'pants', name: '세미 와이드 데님 팬츠', orig: 45900, price: 32900, colors: ['블루', '블랙'], bg: '#dfe3ea', badge: 'N', rv: 1120, star: 4.7, isNew: true },
  { id: 10, cat: '모자', shape: 'cap', name: '워싱 코튼 볼캡', orig: 22900, price: 15900, colors: ['베이지', '블랙', '네이비'], bg: '#ebe6dc', badge: '', rv: 655, star: 4.6, isNew: false },
  { id: 11, cat: '상의', shape: 'top', name: '무지 오버핏 반팔 티셔츠', orig: 19900, price: 12900, colors: ['화이트', '블랙', '그레이'], bg: '#eeeeee', badge: 'BEST', rv: 5402, star: 4.8, isNew: false },
  { id: 12, cat: '아우터', shape: 'outer', name: '플리스 집업 재킷', orig: 59000, price: 39900, colors: ['크림', '브라운'], bg: '#ece5da', badge: 'N', rv: 288, star: 4.5, isNew: true },
];

export const CATS = [
  ['전체', 'top'], ['상의', 'top'], ['아우터', 'outer'], ['바지', 'pants'], ['셔츠', 'shirt'],
  ['니트', 'top'], ['신발', 'shoes'], ['가방', 'bag'], ['모자', 'cap'], ['후드', 'hood'],
];

export const CAT_SHAPE = { 상의: 'top', 아우터: 'outer', 바지: 'pants', 셔츠: 'shirt', 니트: 'top', 신발: 'shoes', 가방: 'bag', 모자: 'cap', 후드: 'hood' };

export const LOOKS = [
  { tag: '출근룩', title: '단정한 니트 + 슬랙스', bg: '#3b3f45', items: [3, 4, 7], shape: 'top', c: '#e9e2d2' },
  { tag: '데이트룩', title: '코트 하나로 끝내는 룩', bg: '#5a4a3c', items: [2, 3, 9], shape: 'coat', c: '#c9b79c' },
  { tag: '여행룩', title: '편하게 걷는 패딩 코디', bg: '#2f4a5c', items: [1, 5, 8, 10], shape: 'outer', c: '#1e1e1e' },
];

export const TABS = ['추천', '랭킹', '신상', '세일'];
export const SIZES = ['S', 'M', 'L', 'XL'];
export const SELL_SIZES = ['FREE', 'S', 'M', 'L', 'XL', 'XXL'];
export const KINDS = ['공지', '코디', '이벤트'];
export const PAYS = ['카드', '카카오페이', '네이버페이'];

export const won = (n) => n.toLocaleString('ko-KR') + '원';
export const off = (p) => Math.round((1 - p.price / p.orig) * 100) + '%';
export const fmtDate = (t) => { const d = new Date(t || 0); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };
