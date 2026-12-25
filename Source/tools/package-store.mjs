// Builds everything that is handed over, from Source/ alone:
//   Demo/                                   portable preview (opens from the folder)
//   RangeHome-complete-with-demo/RangeHome/ the delivery folder
//     RangeHome-website-source.zip          the editable project
//     rangehome-hostinger-upload.zip        what is uploaded to hosting (index.html at its root)
//     Demo/  Documents/  README-AR.md  Hostinger-guide.md  Cloudflare-guide.md
//   RangeHome-complete-with-demo.zip        the same folder, zipped
// Run it with UPDATE-PACKAGE.command (macOS), UPDATE-PACKAGE.cmd (Windows) or: npm run package
import { spawnSync, execFileSync } from 'node:child_process';
import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const SITE = 'RangeHome';
const SLUG = 'rangehome';
const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.resolve(here, '..');
const project = path.resolve(source, '..');
const delivery = path.join(project, `${SITE}-complete-with-demo`);
const inner = path.join(delivery, SITE);

// Every path this script writes or clears must sit inside the project folder.
function inside(target) {
  const full = path.resolve(target);
  if (full !== project && !full.startsWith(project + path.sep)) throw new Error(`Refusing a path outside the project: ${full}`);
  if (existsSync(full) && lstatSync(full).isSymbolicLink()) throw new Error(`Refusing a redirected path: ${full}`);
  return full;
}
function run(label, args) {
  console.log(`\n> ${label}`);
  const done = spawnSync(process.execPath, args, { cwd: source, stdio: 'inherit' });
  if (done.status !== 0) throw new Error(`${label} failed. Nothing was packaged.`);
}

// ---------- a small ZIP writer (deflate, UTF-8 names, Unix permissions kept) ----------
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(buffer) { let c = 0xffffffff; for (let i = 0; i < buffer.length; i += 1) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
const STORED = /\.(webp|jpg|jpeg|png|zip|woff2)$/i; // already compressed
function writeZip(target, entries) {
  const out = inside(target);
  const temp = `${out}.tmp`;
  const parts = [];
  const central = [];
  let offset = 0;
  const stamp = new Date();
  const dosTime = (stamp.getHours() << 11) | (stamp.getMinutes() << 5) | (stamp.getSeconds() >> 1);
  const dosDate = ((stamp.getFullYear() - 1980) << 9) | ((stamp.getMonth() + 1) << 5) | stamp.getDate();
  const names = new Set();
  for (const entry of entries) {
    const name = entry.name.split(path.sep).join('/');
    if (names.has(name) || name.startsWith('/') || name.includes('../')) throw new Error(`Bad archive entry: ${name}`);
    names.add(name);
    const data = entry.data ?? readFileSync(entry.file);
    const packed = STORED.test(name) ? data : zlib.deflateRawSync(data, { level: 9 });
    const method = packed === data ? 0 : 8;
    const nameBytes = Buffer.from(name, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10); local.writeUInt16LE(dosDate, 12); local.writeUInt32LE(crc, 14); local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nameBytes.length, 26);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0); head.writeUInt16LE((3 << 8) | 20, 4); head.writeUInt16LE(20, 6); head.writeUInt16LE(0x0800, 8); head.writeUInt16LE(method, 10);
    head.writeUInt16LE(dosTime, 12); head.writeUInt16LE(dosDate, 14); head.writeUInt32LE(crc, 16); head.writeUInt32LE(packed.length, 20); head.writeUInt32LE(data.length, 24); head.writeUInt16LE(nameBytes.length, 28);
    head.writeUInt32LE((((entry.mode ?? 0o644) | 0o100000) << 16) >>> 0, 38); head.writeUInt32LE(offset, 42);
    parts.push(local, nameBytes, packed);
    central.push(head, nameBytes);
    offset += local.length + nameBytes.length + packed.length;
  }
  if (entries.length > 65000 || offset > 0xfffffff0) throw new Error('Archive too large for this writer');
  const centralSize = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(centralSize, 12); end.writeUInt32LE(offset, 16);
  writeFileSync(temp, Buffer.concat([...parts, ...central, end]));
  // Read it back before it replaces the previous archive.
  const check = listZip(temp);
  if (check.length !== entries.length) throw new Error(`Archive check failed for ${path.basename(out)}: ${check.length} of ${entries.length} entries`);
  for (const [i, entry] of entries.entries()) { const size = (entry.data ?? { length: statSync(entry.file).size }).length; if (check[i].size !== size) throw new Error(`Archive check failed for ${check[i].name}`); }
  renameSync(temp, out);
  return { file: path.relative(project, out), entries: entries.length, bytes: statSync(out).size };
}
function listZip(file) {
  const size = statSync(file).size;
  const fd = openSync(file, 'r');
  try {
    const tail = Buffer.alloc(22); readSync(fd, tail, 0, 22, size - 22);
    if (tail.readUInt32LE(0) !== 0x06054b50) throw new Error('No end record');
    const count = tail.readUInt16LE(10); const dirSize = tail.readUInt32LE(12); const dirAt = tail.readUInt32LE(16);
    const dir = Buffer.alloc(dirSize); readSync(fd, dir, 0, dirSize, dirAt);
    const list = []; let at = 0;
    for (let i = 0; i < count; i += 1) {
      if (dir.readUInt32LE(at) !== 0x02014b50) throw new Error('Bad directory record');
      const nameLength = dir.readUInt16LE(at + 28);
      list.push({ name: dir.toString('utf8', at + 46, at + 46 + nameLength), size: dir.readUInt32LE(at + 24) });
      at += 46 + nameLength + dir.readUInt16LE(at + 30) + dir.readUInt16LE(at + 32);
    }
    return list;
  } finally { closeSync(fd); }
}

// ---------- which files go where ----------
const SKIP = new Set(['node_modules', 'dist', '.DS_Store', 'Thumbs.db', '.git', '.env']);
function walk(dir, prefix) {
  const list = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    if (SKIP.has(entry.name) || entry.name.endsWith('.log') || entry.name.endsWith('.tmp') || entry.isSymbolicLink()) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) list.push(...walk(full, `${prefix}${entry.name}/`));
    else if (entry.isFile()) list.push({ name: `${prefix}${entry.name}`, file: full, mode: entry.name.endsWith('.command') ? 0o755 : 0o644 });
  }
  return list;
}
const one = (file, name) => { if (!existsSync(file)) throw new Error(`Missing file: ${path.relative(project, file)}`); return { name, file, mode: file.endsWith('.command') ? 0o755 : 0o644 }; };
const ROOT_FILES = ['README-AR.md', 'Hostinger-guide.md', 'Cloudflare-guide.md', 'START-DEMO.command', 'START-DEMO.cmd', 'UPDATE-PACKAGE.command', 'UPDATE-PACKAGE.cmd', '.gitignore'];
const CLIENT_DOCS = ['README-AR.md', 'SOURCES.md', 'IMAGE-ASSETS.md'];
const SOURCE_PARTS = ['live', 'migrations', 'shared', 'site', 'tests', 'tools', 'worker'];
const SOURCE_FILES = ['package.json', 'package-lock.json', 'README-AR.md', 'wrangler.jsonc', '.gitignore'];
// Internal files never leave the project folder.
const NEVER = /(^|\/)(AGENTS\.md|[A-Z]+-CONTEXT\.md|Evidence|Archives|public-preview|node_modules|\.env)(\/|$)/;

// ---------- build ----------
run('Checks', ['tests/check.mjs']);
// "--index" (with SITE_URL set) builds the copy that search engines may read; see Source/README-AR.md.
run('Build the site', ['tools/build.mjs', 'site', ...(process.argv.includes('--index') ? ['--index'] : [])]);
run('Build the demo', ['tools/build.mjs', 'demo']);

const sourceEntries = [
  ...ROOT_FILES.map((name) => one(path.join(project, name), `${SITE}/${name}`)),
  ...SOURCE_FILES.map((name) => one(path.join(source, name), `${SITE}/Source/${name}`)),
  ...SOURCE_PARTS.flatMap((part) => walk(path.join(source, part), `${SITE}/Source/${part}/`)),
  ...CLIENT_DOCS.map((name) => one(path.join(project, 'Documents', name), `${SITE}/Documents/${name}`)),
  ...walk(path.join(project, 'Documents', 'Media-originals'), `${SITE}/Documents/Media-originals/`),
];
const uploadEntries = walk(path.join(source, 'dist'), '');
if (!uploadEntries.some((e) => e.name === 'index.html')) throw new Error('The upload archive must hold index.html at its root');
for (const entry of [...sourceEntries, ...uploadEntries]) if (NEVER.test(entry.name)) throw new Error(`Internal file in an archive: ${entry.name}`);

// The delivery folder is rebuilt beside the old one and swapped in, so nothing is cleared in place.
inside(delivery);
const fresh = inside(`${delivery}.new`);
if (existsSync(fresh)) rmSync(fresh, { recursive: true });
const freshInner = path.join(fresh, SITE);
mkdirSync(freshInner, { recursive: true });
const summary = [];
summary.push(writeZip(path.join(freshInner, `${SITE}-website-source.zip`), sourceEntries));
summary.push(writeZip(path.join(freshInner, `${SLUG}-hostinger-upload.zip`), uploadEntries));
cpSync(path.join(project, 'Demo'), path.join(freshInner, 'Demo'), { recursive: true });
mkdirSync(path.join(freshInner, 'Documents'));
for (const name of CLIENT_DOCS) cpSync(path.join(project, 'Documents', name), path.join(freshInner, 'Documents', name));
cpSync(path.join(source, 'tools', 'delivery-README-AR.md'), path.join(freshInner, 'README-AR.md'));
for (const name of ['Hostinger-guide.md', 'Cloudflare-guide.md']) cpSync(path.join(project, name), path.join(freshInner, name));
if (existsSync(delivery)) { const old = inside(`${delivery}.old`); if (existsSync(old)) rmSync(old, { recursive: true }); renameSync(delivery, old); renameSync(fresh, delivery); rmSync(old, { recursive: true }); } else renameSync(fresh, delivery);

const completeEntries = walk(inner, `${SITE}/`);
for (const entry of completeEntries) if (NEVER.test(entry.name)) throw new Error(`Internal file in the delivery: ${entry.name}`);
summary.push(writeZip(path.join(project, `${SITE}-complete-with-demo.zip`), completeEntries));

// Keep the folder view clean: only the delivery folder and its ZIP stay visible.
const INTERNAL = ['Source', 'Demo', 'Documents', 'AGENTS.md', 'RANGEHOME-CONTEXT.md', 'README-AR.md', 'Hostinger-guide.md', 'Cloudflare-guide.md', 'UPDATE-PACKAGE.command', 'UPDATE-PACKAGE.cmd', 'START-DEMO.command', 'START-DEMO.cmd', '.gitignore'];
let hidden = 'not on this system';
try {
  const present = INTERNAL.map((name) => path.join(project, name)).filter((p) => existsSync(p));
  if (process.platform === 'darwin') { execFileSync('chflags', ['hidden', ...present]); hidden = 'yes (Finder: Cmd+Shift+. shows them)'; }
  else if (process.platform === 'win32') { for (const p of present) execFileSync('attrib', ['+h', p]); hidden = 'yes'; }
} catch (error) { hidden = `could not hide: ${error.message}`; }

for (const item of summary) item.file = item.file.replace(`${SITE}-complete-with-demo.new`, `${SITE}-complete-with-demo`);
console.log(`\n${JSON.stringify({ archives: summary, demoFiles: walk(path.join(project, 'Demo'), '').length, deliveryFiles: completeEntries.length, internalItemsHidden: hidden }, null, 2)}`);
console.log(`\nDone. Hand over: ${SITE}-complete-with-demo.zip (or the folder ${SITE}-complete-with-demo).`);
