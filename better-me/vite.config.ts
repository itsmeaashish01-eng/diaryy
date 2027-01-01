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

/** The edition for Claude is one self-contained page: its frame has no install, no service worker and no files of ours. */
function onePage(): Plugin {
  const about = 'A private daily companion for 2027, with morning and evening check-ins, habits, a reading timer, a journal, a full-year planner and calendar, and weekly, monthly and yearly reviews. Entries are encrypted in the page with the reader’s own password. Calm navy, cream and sage design for phone and computer. Also: habit tracker, diary, reflection app.';
  return {
    name: 'one-page', enforce: 'post',
    transformIndexHtml: { order: 'pre', handler: (html) => html.replace(/\s*<link [^>]*>/g, '').replace('<!--splash-->', '').replace('</title>', `</title>\n    <meta name="claude:search" content="${about}" />\n    <script type="application/json" id="claude-artifacts-manifest">{"permissions": ["notifications", "menu-bar"]}</script>`) },
    generateBundle(_, bundle) {
      const html = bundle['index.html'] as any, js = Object.values(bundle).filter((f) => f.type === 'chunk'), css = Object.values(bundle).filter((f) => f.fileName.endsWith('.css')) as any[];
      if (js.length !== 1) throw new Error('expected a single script');
      // Vite fills in its preload marks after this runs; with one file there is nothing to preload.
      // Functions as replacements, because the code itself contains "$&".
      html.source = String(html.source).replace(/\s*<(script|link)[^>]*(assets\/)[^>]*>(<\/script>)?/g, '')
        .replace('</head>', () => `<style>${css.map((c) => c.source).join('')}</style>\n  </head>`)
        .replace('</body>', () => `<script type="module">${(js[0] as any).code.replace(/__VITE_PRELOAD__\w*/g, 'void 0').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</script>\n  </body>`);
      for (const f of Object.keys(bundle)) if (f !== 'index.html') delete bundle[f];
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwind(), ...(mode === 'claude' ? [onePage()] : [splash(), serviceWorker()])],
  ...(mode === 'claude' ? { publicDir: false as const } : {}),
  // jsPDF's HTML and SVG renderers are never used here, and weigh 400 kB.
  resolve: { alias: Object.fromEntries(['html2canvas', 'dompurify', 'canvg'].map((m) => [m, new URL('./src/lib/empty.ts', import.meta.url).pathname])) },
  build: mode === 'claude'
    ? { target: 'es2022', outDir: 'dist-claude', assetsInlineLimit: 10_000_000, chunkSizeWarningLimit: 4000, rolldownOptions: { output: { codeSplitting: false } } }
    : { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
}));
