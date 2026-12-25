// Builds the site from Source/.
//   node tools/build.mjs site [--index]  -> Source/dist/  (what is uploaded to hosting)
//   node tools/build.mjs demo            -> ../Demo/      (portable copy that opens from a folder)
//   node tools/build.mjs live [--index]  -> Source/dist-live/  (served by the Worker in worker/, on Cloudflare)
// --index (or SITE_INDEX=1) lets search engines in. Without it the hosted build tells them to
// stay out, which is right while the site is a concept.
import { build } from 'esbuild';
import { cp, mkdir, readFile, readdir, rm, writeFile, stat, lstat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { splashHTML } from '../site/src/splash.js';
import { appHead, writeLiveFiles } from '../live/files.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.resolve(here, '..');
const project = path.resolve(source, '..');
const mode = process.argv[2] || 'site';
if (!['site', 'demo', 'live'].includes(mode)) throw new Error(`Unknown build mode: ${mode}`);
const index = process.argv.includes('--index') || process.env.SITE_INDEX === '1';
const out = mode === 'demo' ? path.join(project, 'Demo') : path.join(source, mode === 'live' ? 'dist-live' : 'dist');
const APP = { ar: 'رينج هوم', short: 'إدارة رينج', about: 'طلبات المتجر ومنتجاته وأسعاره.', theme: '#2a1418', back: '#fbf7f2', icons: '/assets/brand/', start: '/admin/', tabs: [['الطلبات', 'orders'], ['المنتجات والأسعار', 'products']] };

// Never follow a redirected output folder when clearing the previous build.
for (const dir of [out]) {
  try { if ((await lstat(dir)).isSymbolicLink()) throw new Error(`Refusing symlinked build output: ${dir}`); } catch (error) { if (error.code !== 'ENOENT') throw error; }
}
if (path.dirname(out) !== project && path.dirname(out) !== source) throw new Error(`Unexpected output folder: ${out}`);
await rm(out, { recursive: true, force: true });
await mkdir(path.join(out, 'admin'), { recursive: true });

const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
const common = { bundle: true, format: 'iife', target: ['es2020', 'safari14'], minify: true, legalComments: 'none', charset: 'utf8', define: { __MODE__: JSON.stringify(mode) }, logLevel: 'warning' };
await build({ ...common, entryPoints: [path.join(source, 'site/src/app.js')], outfile: path.join(out, 'app.js') });
await build({ ...common, entryPoints: [path.join(source, 'site/admin/src/admin.js')], outfile: path.join(out, 'admin/admin.js') });

let socialImage = '';
if (process.env.SITE_URL?.trim()) {
  const url = new URL(process.env.SITE_URL.trim());
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw new Error('SITE_URL must be an HTTPS address without credentials, query or fragment');
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/`;
  const image = new URL('assets/brand/share.jpg', url).href.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  socialImage = `<meta property="og:image" content="${image}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><link rel="canonical" href="${url.href.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}">`;
}
const robots = index && mode !== 'demo' ? '' : '<meta name="robots" content="noindex, nofollow">';
const preload = mode === 'demo' ? '' : '<link rel="preload" href="assets/fonts/alexandria-arabic-wght-normal.woff2" as="font" type="font/woff2" crossorigin>';
for (const [from, to] of [['site/index.html', 'index.html'], ['site/admin/index.html', 'admin/index.html']]) {
  const html = (await readFile(path.join(source, from), 'utf8')).replaceAll('__BUILD__', stamp).replace('<!-- __SOCIAL_IMAGE__ -->', socialImage).replace('<!-- __ROBOTS__ -->', robots).replace('<!-- __PRELOAD__ -->', preload).replace('<!-- __SPLASH__ -->', splashHTML())
    // The section "Alerts & email" is one plain script. The live copy marks it as live (live/files.mjs).
    .replace('<!-- __APP__ -->', mode === 'live' ? appHead(APP) : '<link rel="stylesheet" href="../live-panel.css">\n<script src="../live-panel.js" defer></script>');
  await writeFile(path.join(out, to), html);
}
// A page opened straight from a folder (file://) may be refused its font files, so the
// demo carries the fonts inside the stylesheets.
async function css(from, to) {
  let text = await readFile(path.join(source, from), 'utf8');
  // Every text size of the storefront follows --fs, the text size chosen in the admin.
  if (from === 'site/styles.css') text = text.replace(/font-size:((?:[\d.]+px)|clamp\([^()]*\))/g, 'font-size:calc($1*var(--fs))');
  if (mode === 'demo') {
    for (const ref of new Set([...text.matchAll(/url\('([^')]+\.woff2)'\)/g)].map((m) => m[1]))) {
      const data = await readFile(path.resolve(path.dirname(path.join(source, from)), ref));
      text = text.replaceAll(`url('${ref}')`, `url('data:font/woff2;base64,${data.toString('base64')}')`);
    }
  }
  await writeFile(path.join(out, to), text);
}
await css('site/styles.css', 'styles.css');
await css('site/admin/admin.css', 'admin/admin.css');
await cp(path.join(source, 'site/assets'), path.join(out, 'assets'), { recursive: true });
await cp(path.join(source, 'site/boot.js'), path.join(out, 'boot.js'));
if (mode !== 'live') for (const name of ['live-panel.js', 'live-panel.css']) await cp(path.join(source, 'live', name), path.join(out, name));
if (mode === 'demo') await rm(path.join(out, 'assets/fonts'), { recursive: true, force: true });

// What the pages may reach. Everything comes from the site itself, with two exceptions that stay
// unused until the shop sets them up in the admin: Google measurement (after the visitor agrees)
// and order alerts (Telegram, CallMeBot).
const GOOGLE = 'https://*.google-analytics.com https://*.googletagmanager.com https://*.g.doubleclick.net https://*.google.com https://*.google.jo';
const CSP = [
  "default-src 'self'", "script-src 'self' https://www.googletagmanager.com", "style-src 'self'", `img-src 'self' data: blob: ${GOOGLE}`, "font-src 'self'",
  `connect-src 'self' ${GOOGLE} https://*.analytics.google.com https://pagead2.googlesyndication.com https://api.telegram.org https://api.callmebot.com`,
  'frame-src https://td.doubleclick.net https://www.googletagmanager.com', "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'",
].join('; ');

if (mode === 'site') {
  await writeFile(path.join(out, 'robots.txt'), index ? 'User-agent: *\nDisallow: /admin/\n' : 'User-agent: *\nDisallow: /\n');
  // Apache (Hostinger): caching, safe headers, and nothing listed or indexed under /admin/.
  await writeFile(path.join(out, '.htaccess'), [
    'Options -Indexes', 'AddDefaultCharset UTF-8', '<IfModule mod_headers.c>', '  Header always set X-Content-Type-Options "nosniff"', '  Header always set Referrer-Policy "strict-origin-when-cross-origin"', '  Header always set X-Frame-Options "DENY"', '  Header always set Strict-Transport-Security "max-age=31536000" env=HTTPS',
    '  Header always set Permissions-Policy "camera=(), microphone=(), geolocation=()"',
    `  Header always set Content-Security-Policy "${CSP}"`,
    '  <FilesMatch "\\.(webp|jpg|png|svg|woff2)$">', '    Header set Cache-Control "public, max-age=2592000"', '  </FilesMatch>', '  <FilesMatch "^content\\.json$">', '    Header set Cache-Control "no-cache"', '  </FilesMatch>', '</IfModule>',
    '<IfModule mod_mime.c>', '  AddType image/webp .webp', '  AddType font/woff2 .woff2', '</IfModule>', '',
  ].join('\n'));
  await writeFile(path.join(out, 'admin/.htaccess'), '<IfModule mod_headers.c>\n  Header set X-Robots-Tag "noindex, nofollow"\n  Header set Cache-Control "no-store"\n</IfModule>\n');
}
if (mode === 'live') {
  await writeFile(path.join(out, 'robots.txt'), index ? 'User-agent: *\nDisallow: /admin/\n' : 'User-agent: *\nDisallow: /\n');
  // The server sends the alerts here, so the pages themselves reach only the site and Google.
  await writeLiveFiles({ out, stamp, app: APP, forever: ['/assets/*'], adminPaths: ['/admin/*'], csp: `${CSP.replace(' https://api.telegram.org https://api.callmebot.com', '')}; worker-src 'self'; manifest-src 'self'` });
}
if (mode === 'demo') {
  await writeFile(path.join(out, 'Open-demo.html'), '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>Range Home demo</title><meta http-equiv="refresh" content="0; url=index.html#/"><p style="font-family:sans-serif;padding:24px"><a href="index.html#/">افتح العرض التجريبي / Open the demo</a></p></html>\n');
  await writeFile(path.join(out, 'START-DEMO.command'), '#!/bin/sh\n# macOS: double-click to open the demo in the default browser.\ncd "$(dirname "$0")" || exit 1\nopen "Open-demo.html"\n', { mode: 0o755 });
  await writeFile(path.join(out, 'START-DEMO.cmd'), '@echo off\r\nstart "" "%~dp0Open-demo.html"\r\n');
  await cp(path.join(source, 'tools/demo-README-AR.md'), path.join(out, 'README-AR.md'));
}

async function count(dir) { let n = 0; let bytes = 0; for (const e of await readdir(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { const c = await count(p); n += c.n; bytes += c.bytes; } else { n += 1; bytes += (await stat(p)).size; } } return { n, bytes }; }
const total = await count(out);
console.log(JSON.stringify({ mode, index, out: path.relative(project, out), files: total.n, bytes: total.bytes, app: (await stat(path.join(out, 'app.js'))).size, admin: (await stat(path.join(out, 'admin/admin.js'))).size }));
