import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// 홈 화면에 설치할 수 있도록 서비스 워커 등록 (지원하는 곳에서만)
if ('serviceWorker' in navigator && import.meta.env.PROD && !window.claude) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  });
}
