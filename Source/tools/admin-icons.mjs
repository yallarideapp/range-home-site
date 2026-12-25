// The admin app's icons: the shop's own mark on another colour, so the owner tells the app from the shop.
// Full squares, because phones cut their own corners. Needs rsvg-convert (librsvg).
//   node tools/admin-icons.mjs
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BG = '#2a1418'; const SWAP = {};
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../site/assets/brand');
const svg = await readFile(path.join(out, 'favicon.svg'), 'utf8');
const [x, y, w, h] = /viewBox="([^"]+)"/.exec(svg)[1].split(/\s+/).map(Number);
const mark = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<rect[^>]*\/>/, '').replace(/<path fill="#fff" d="M0 0h64v64H0z"\/>/, '');
const paint = (flat) => mark.replace(/(fill|stroke)="(#[0-9a-f]{3,6})"/gi, (all, k, c) => `${k}="${flat || SWAP[c] || c}"`);
const square = (size, flat) => { const side = Math.max(w, h) / size; const at = [x + w / 2 - side / 2, y + h / 2 - side / 2]; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${at[0]} ${at[1]} ${side} ${side}">${flat ? '' : `<rect x="${at[0]}" y="${at[1]}" width="${side}" height="${side}" fill="${BG}"/>`}${paint(flat)}</svg>`; };
for (const [name, px, size, flat] of [['admin-180', 180, 1], ['admin-192', 192, 1], ['admin-512', 512, 1], ['admin-maskable-512', 512, 0.8], ['admin-badge', 96, 1, '#ffffff']]) {
  try { execFileSync('rsvg-convert', ['-w', String(px), '-h', String(px), '-o', path.join(out, `${name}.png`)], { input: square(size, flat) }); } catch { console.log(`${name}.png kept as it is: rsvg-convert is not installed`); }
}
console.log('admin icons written');
