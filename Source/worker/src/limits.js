// Counts tries in D1, so a limit holds across every server that runs the site.
import { randomHex, sha256, Refuse } from './http.js';

let salt = '';
const readSalt = (env) => env.DB.prepare("SELECT value FROM meta WHERE name = 'ip-salt'").first('value');
// The first table file makes this value. Should it ever be missing, a new random one is kept: never a fixed word.
async function makeSalt(env) {
  await env.DB.prepare("INSERT INTO meta (name, value) VALUES ('ip-salt', ?) ON CONFLICT (name) DO NOTHING").bind(randomHex(16)).run();
  return readSalt(env);
}
export async function visitor(request, env) {
  if (!salt) salt = (await readSalt(env)) || (await makeSalt(env));
  let ip = request.headers.get('CF-Connecting-IP') || 'none';
  if (ip.includes(':')) {
    // One home or phone holds a whole /56 of IPv6 addresses: count them as one visitor.
    const [head, tail] = ip.split('::');
    const left = head ? head.split(':') : [];
    const right = tail ? tail.split(':') : [];
    const all = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
    ip = `${all.slice(0, 3).map((x) => x.padStart(4, '0')).join(':')}:${(all[3] || '0').padStart(4, '0').slice(0, 2)}`;
  }
  return (await sha256(`${salt}|${ip}`)).slice(0, 32);
}

const TAKE = `INSERT INTO attempts (key, count, resets) VALUES (?1, 1, ?2)
  ON CONFLICT (key) DO UPDATE SET count = CASE WHEN resets <= ?3 THEN 1 ELSE count + 1 END, resets = CASE WHEN resets <= ?3 THEN ?2 ELSE resets END
  RETURNING count`;

// rules: [[key, max, seconds], …]. Every key is counted at once, before the work it protects.
export async function take(env, rules) {
  const now = Math.floor(Date.now() / 1000);
  const rows = await env.DB.batch(rules.map(([key, , seconds]) => env.DB.prepare(TAKE).bind(key, now + seconds, now)));
  if (rows.some((row, i) => row.results[0].count > rules[i][1])) {
    // Seen in the dashboard's logs. Only the kind of limit is named, never the visitor.
    console.warn('limit reached', rules[0][0].split(':')[0]);
    throw new Refuse(429, 'locked');
  }
}
export const giveBack = (env, key) => env.DB.prepare('UPDATE attempts SET count = max(0, count - 1) WHERE key = ?').bind(key).run();
export const sweep = (env) => { const now = Math.floor(Date.now() / 1000); return env.DB.batch([env.DB.prepare('DELETE FROM attempts WHERE resets <= ?').bind(now), env.DB.prepare('DELETE FROM sessions WHERE expires <= ?').bind(now), env.DB.prepare('DELETE FROM customer_sessions WHERE expires <= ?').bind(now), env.DB.prepare('DELETE FROM password_resets WHERE expires <= ?').bind(now)]); };
