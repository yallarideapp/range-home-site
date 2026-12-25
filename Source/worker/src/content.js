// What the owner changes in the panel, as one versioned row. Visitors get it as the same small file the
// site has always read (SITE.contentFile), so the pages themselves need no server code.
import { json, readJson, Refuse } from './http.js';
import { SITE, cleanSite, forVisitors } from './site.js';

const row = (env) => env.DB.prepare('SELECT version, json, public_json, saved_at FROM content WHERE id = 1').first();
export async function published(env) { const r = await row(env); return r ? JSON.parse(r.json) : null; }

export async function contentFile(request, env) {
  const r = await row(env);
  const tag = `"c${r ? r.version : 0}"`;
  const headers = { ETag: tag, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' };
  if ((request.headers.get('If-None-Match') || '').split(',').some((x) => x.trim().replace(/^W\//, '') === tag)) return new Response(null, { status: 304, headers });
  const data = r ? r.public_json : 'null';
  if (SITE.contentFile.kind === 'json') return new Response(data, { headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
  // A script that only assigns data. LIVE_CONTENT tells the page that this is the shop's current content.
  const text = data.replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return new Response(`window.${SITE.contentFile.name} = ${text};\nwindow.LIVE_CONTENT = true;\n`, { headers: { ...headers, 'Content-Type': 'text/javascript; charset=utf-8' } });
}

export async function adminContent(env) {
  const r = await row(env);
  return json(`{"ok":true,"version":${r ? r.version : 0},"savedAt":${JSON.stringify(r ? r.saved_at : '')},"content":${r ? r.json : 'null'}}`);
}

export async function publish(request, env) {
  const body = await readJson(request, 1500000);
  if (!Number.isInteger(body.version) || body.version < 0) throw new Refuse(400, 'version');
  const content = cleanSite(body.content);
  const all = JSON.stringify(content);
  if (/data:image\//.test(all)) throw new Refuse(400, 'photo-inline');
  const open = JSON.stringify(forVisitors(content));
  const now = new Date().toISOString();
  // The version the panel loaded must still be the live one, or someone else has published since.
  const saved = body.version === 0
    ? await env.DB.prepare('INSERT INTO content (id, version, json, public_json, saved_at) VALUES (1, 1, ?, ?, ?) ON CONFLICT (id) DO NOTHING RETURNING version').bind(all, open, now).first()
    : await env.DB.prepare('UPDATE content SET version = version + 1, json = ?, public_json = ?, saved_at = ? WHERE id = 1 AND version = ? RETURNING version').bind(all, open, now, body.version).first();
  if (!saved) throw new Refuse(409, 'conflict');
  return json(`{"ok":true,"version":${saved.version},"savedAt":${JSON.stringify(now)},"content":${all}}`);
}
