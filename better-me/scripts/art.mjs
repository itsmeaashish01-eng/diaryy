// Draws the icon and the iPhone launch screens from one SVG. Run only when
// the artwork changes: `npm run art`. Needs Playwright on the machine.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const mark = (w = 1) => `<g stroke-linecap="round" fill="none">
  <path d="M96 318A160 160 0 0 1 416 318" stroke="#f7f1e5" stroke-opacity=".34" stroke-width="${8 * w}" stroke-dasharray="1 25"/>
  <path d="M180 318a76 76 0 0 1 152 0z" fill="#d8b36a"/>
  <path d="M84 318H428" stroke="#f7f1e5" stroke-width="${11 * w}"/><path d="M180 358H332" stroke="#86ab90" stroke-width="${11 * w}"/></g>`;
const icon = (r, scale = 1) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#101c33"/><stop offset="1" stop-color="#1f3156"/></linearGradient></defs><rect width="512" height="512" rx="${r}" fill="url(#g)"/><g transform="translate(256 256) scale(${scale}) translate(-256 -264)">${mark()}</g></svg>`;

mkdirSync('public/icons', { recursive: true }); mkdirSync('public/splash', { recursive: true });
writeFileSync('public/icons/icon.svg', icon(112));
const b = await chromium.launch();
const shot = async (html, w, h, path, dpr = 1, omit = false) => {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  await p.setContent(`<style>*{margin:0}svg{display:block}</style>${html}`);
  await p.screenshot({ path, omitBackground: omit }); await p.close();
};
const size = (svg, n) => svg.replace('<svg ', `<svg width="${n}" height="${n}" `);
await shot(size(icon(112), 192), 192, 192, 'public/icons/icon-192.png', 1, true);
await shot(size(icon(112), 512), 512, 512, 'public/icons/icon-512.png', 1, true);
await shot(size(icon(0, 0.8), 512), 512, 512, 'public/icons/icon-maskable-512.png');
await shot(size(icon(0), 180), 180, 180, 'public/icons/apple-touch-icon.png'); // iOS rounds it itself
await shot('<svg width="96" height="96" viewBox="84 150 344 250"><path d="M150 318a106 106 0 0 1 212 0z" fill="#fff"/><path d="M90 322H422M170 376H342" stroke="#fff" stroke-width="26" stroke-linecap="round"/></svg>', 96, 96, 'public/icons/badge.png', 1, true);

const phones = [[440, 956, 3], [430, 932, 3], [428, 926, 3], [420, 912, 3], [414, 896, 3], [414, 896, 2], [402, 874, 3], [393, 852, 3], [390, 844, 3], [375, 812, 3], [375, 667, 2], [320, 568, 2]];
await Promise.all(phones.map(([w, h, r]) => shot(
  `<div style="width:${w}px;height:${h}px;background:#14223c;position:relative"><svg width="190" height="190" viewBox="0 0 512 512" style="position:absolute;left:${w / 2 - 95}px;top:${h * 0.43 - 118}px">${mark()}</svg></div>`, w, h, `public/splash/${w}x${h}@${r}.png`, r)));
await b.close();
