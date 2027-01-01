import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { CLAUDE } from './lib/claude.ts';
import { openStore } from './lib/store.ts';
import './style.css';

const root = createRoot(document.getElementById('root')!);

openStore().then(
  () => root.render(<App />),
  () => root.render(
    <main className="mx-auto max-w-md p-8"><h1>Better Me can’t open its storage</h1>
      <p className="mt-3">This usually means private browsing is on. Open the app in a normal window, or from your Home Screen.</p></main>),
);

if ('serviceWorker' in navigator && import.meta.env.PROD && !CLAUDE) {
  void navigator.serviceWorker.register('/sw.js').catch((e) => console.error('service worker', e));
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (typeof e.data?.go === 'string' && e.data.go.startsWith('/#/')) location.hash = e.data.go.slice(2);
  });
}

// A page left open across an update can ask for a file that has since been
// replaced. Starting again picks up the new version; entries save on the way out.
addEventListener('vite:preloadError', () => { if (navigator.onLine) location.reload(); });
