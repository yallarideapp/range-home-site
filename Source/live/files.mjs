// What only the live copy needs beside the site itself: the admin app's card, its helper, the page shown
// without a connection, the page for a wrong address, and the headers. The other copies never get these files.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// panel: { js, css } when those two files live somewhere else in the project.
// app: { ar, short, about, theme, back, icons: '/assets/…/', start: '/admin/' or '/admin', tabs: [[Arabic name, hash], …] }
export async function writeLiveFiles({ out, stamp, app, csp, forever = [], adminPaths = [app.start], panel = {} }) {
  await mkdir(out, { recursive: true });
  const read = (name) => readFile(path.join(here, name), 'utf8');
  const fill = (text) => text.replaceAll('__BUILD__', stamp).replaceAll('__ICONS__', app.icons).replaceAll('__START__', app.start).replaceAll('__ORDERS__', app.orders || '#orders').replaceAll('__AR__', app.ar).replaceAll('__THEME__', app.theme);
  for (const name of ['admin-sw.js', 'admin-offline.html', '404.html']) await writeFile(path.join(out, name), fill(await read(name)));
  await writeFile(path.join(out, 'live-panel.js'), `window.LIVE_SITE = true;\n${await readFile(panel.js || path.join(here, 'live-panel.js'), 'utf8')}`);
  await writeFile(path.join(out, 'live-panel.css'), await readFile(panel.css || path.join(here, 'live-panel.css'), 'utf8'));
  const icon = (size, purpose, file = `admin-${size}`) => ({ src: `${app.icons}${file}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose });
  await writeFile(path.join(out, 'admin.webmanifest'), `${JSON.stringify({
    id: app.start, name: `إدارة ${app.ar}`, short_name: app.short, description: app.about, lang: 'ar', dir: 'rtl', start_url: app.start, scope: '/admin', display: 'standalone',
    background_color: app.back, theme_color: app.theme, icons: [icon(192, 'any'), icon(512, 'any'), icon(512, 'maskable', 'admin-maskable-512')],
    shortcuts: app.tabs.map(([name, hash]) => ({ name, url: `${app.start}#${hash}`, icons: [{ src: `${app.icons}admin-192.png`, sizes: '192x192' }] })),
  }, null, 2)}\n`);
  const all = ['X-Content-Type-Options: nosniff', 'Referrer-Policy: strict-origin-when-cross-origin', 'X-Frame-Options: DENY', 'Strict-Transport-Security: max-age=31536000', 'Permissions-Policy: camera=(), microphone=(), geolocation=()', `Content-Security-Policy: ${csp}`];
  const block = (address, lines) => [address, ...lines.map((l) => `  ${l}`)];
  await writeFile(path.join(out, '_headers'), [
    ...block('/*', all),
    ...forever.flatMap((address) => block(address, ['Cache-Control: public, max-age=2592000'])),
    ...[...adminPaths, '/admin-offline'].flatMap((address) => block(address, ['X-Robots-Tag: noindex, nofollow', 'Cache-Control: no-store'])),
    ...block('/admin-sw.js', ['Cache-Control: no-cache']), '',
  ].join('\n'));
}
// What the live admin page carries in its <head>.
export const appHead = (app) => `<link rel="manifest" href="/admin.webmanifest">\n<link rel="apple-touch-icon" href="${app.icons}admin-180.png">\n<meta name="apple-mobile-web-app-title" content="${app.short}">\n<meta name="mobile-web-app-capable" content="yes">\n<link rel="stylesheet" href="/live-panel.css">\n<script src="/live-panel.js" defer></script>`;
