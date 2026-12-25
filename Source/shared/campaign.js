// A campaign (a season, a sale, a prize draw) with a first and a last day. Days are Amman's days:
// the last day counts until midnight there, wherever the visitor's clock is set.
export const dayOk = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
export const ammanDay = (now = Date.now()) => new Date(now + 3 * 3600000).toISOString().slice(0, 10);
const days = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

// null when there is nothing to show; otherwise { state: 'soon' | 'on' | 'last', left } where left is
// the number of days until it starts ('soon') or the days that remain with today counted ('on').
export function campaignState(c, now = Date.now()) {
  if (!c?.on || !(c.ar || c.en) || !dayOk(c.start) || !dayOk(c.end) || c.end < c.start) return null;
  const today = ammanDay(now);
  if (today > c.end) return null;
  if (today < c.start) return { state: 'soon', left: days(today, c.start) };
  const left = days(today, c.end) + 1;
  return { state: left === 1 ? 'last' : 'on', left };
}
