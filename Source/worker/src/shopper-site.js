// What the shopper accounts need from this site: the cookie's name, the rules for emails and passwords, one form
// for mobile numbers, and how a shopper's own orders read.
import '../../live/shopper-rules.js';
import { SITE, mine, mobileOf } from './site.js';

export { mobileOf };
export const RULES = globalThis.ShopperRules;
export const COOKIE = SITE.cookie.replace(/_admin$/, '_customer');
const PAGE = 50;
// Never the mobile number or the address: they are not needed to know an order again.
export async function history(env, id, before) {
  const { results } = await env.DB.prepare(`SELECT seq, no, at, status, data, total FROM orders WHERE customer_id = ? AND seq < ? ORDER BY seq DESC LIMIT ${PAGE + 1}`).bind(id, before).all();
  return { orders: results.slice(0, PAGE).map(({ no, at, status, data, total }) => ({ no, at, status, ...mine({ ...JSON.parse(data), total }) })), next: results.length > PAGE ? results[PAGE - 1].seq : null };
}
