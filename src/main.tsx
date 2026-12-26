import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// Register offline-first PWA service worker in production web builds
// (skip inside dev server and Capacitor native WebView where assets are bundled locally).
if (
  import.meta.env.PROD &&
  'serviceWorker' in navigator &&
  window.location.protocol !== 'capacitor:' &&
  window.location.protocol !== 'file:'
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration is optional; fail silently on restricted webviews.
    });
  });
}
