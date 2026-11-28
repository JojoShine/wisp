import React from 'react';
import ReactDOM from 'react-dom/client';
import { getCurrentWindow } from '@tauri-apps/api/window';
import 'katex/dist/katex.min.css';
import './styles/tokens.css';
import { App } from './App';
import { isTauriRuntime } from './utils/tauriBridge';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Reveal the native window only after the dark/light splash is painted (zero white flash)
requestAnimationFrame(() => {
  if (isTauriRuntime()) {
    void getCurrentWindow().show();
  }
});

// Smoothly dismiss the W-stroke opening splash once the stroke + amber dot finish
const splash = document.getElementById('wisp-splash');
if (splash) {
  window.setTimeout(() => {
    splash.classList.add('wisp-splash-leave');
    window.setTimeout(() => {
      splash.remove();
    }, 300);
  }, 860);
}
