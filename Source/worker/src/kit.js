// What push.js and mail.js need, spoken in this site's own helpers.
import { Refuse, json, plain, randomHex, readJson, sha256 } from './http.js';
import { take } from './limits.js';

export { Refuse, json, randomHex, readJson, sha256 };
export const iso = () => new Date().toISOString();
export const line = (value, max) => plain(value, max).replace(/\s+/g, ' ');
export const limit = (env, key, max, seconds) => take(env, [[key, max, seconds]]);
export const emailOf = (value) => { const v = typeof value === 'string' ? value.trim().toLowerCase() : ''; return v.length <= 254 && /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(v) ? v : ''; };
