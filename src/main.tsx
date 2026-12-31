import { createRoot } from 'react-dom/client';
import './hooks/usePWAInstall';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      // Ignore registration failures in sandboxed iframe previews or Incognito restrictions
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
