import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

// iPhone launch screens: one exact image per screen size, or iOS shows white.
function splash(): Plugin {
  return {
    name: 'splash', transformIndexHtml(html) {
      const dir = 'public/splash';
      const links = (existsSync(dir) ? readdirSync(dir) : []).map((f) => {
        const [, w, h, r] = /(\d+)x(\d+)@(\d)/.exec(f)!;
        return `<link rel="apple-touch-startup-image" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)" href="/splash/${f}" />`;
      });
      return html.replace('<!--splash-->', links.join('\n    '));
    },
  };
}

function serviceWorker(): Plugin {
  return {
    name: 'service-worker', apply: 'build', enforce: 'post',
    generateBundle(_, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.html') && !f.endsWith('.map'));
      const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
      const pub = walk('public').map((f) => f.slice(7)).filter((f) => !f.startsWith('splash/') && !f.startsWith('_'));
      const files = ['/', ...built.map((f) => '/' + f), ...pub.map((f) => '/' + f)];
      const h = createHash('sha256');
      for (const f of Object.values(bundle)) h.update(f.fileName).update(f.type === 'chunk' ? f.code : f.source);
      for (const f of pub) h.update(readFileSync('public/' + f));
      h.update(readFileSync('src/sw.js')).update(readFileSync('index.html'));
      this.emitFile({
        type: 'asset', fileName: 'sw.js',
        source: readFileSync('src/sw.js', 'utf8').replace('__VERSION__', h.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files)),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwind(), splash(), serviceWorker()],
  // jsPDF's HTML and SVG renderers are never used here, and weigh 400 kB.
  resolve: { alias: Object.fromEntries(['html2canvas', 'dompurify', 'canvg'].map((m) => [m, new URL('./src/lib/empty.ts', import.meta.url).pathname])) },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
});
