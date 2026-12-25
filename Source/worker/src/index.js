// One Worker answers /api/* and the site's own content file. Every other file is served free as a static file.
import { Refuse, json, sameOrigin } from './http.js';
import { sweep } from './limits.js';
import { adminContent, contentFile, publish } from './content.js';
import { changeOrder, listOrders, placeOrder } from './orders.js';
import { getPhoto, savePhoto } from './photos.js';
import { changePassword, login, logout, needAdmin, prove, setup, status } from './auth.js';
import { alertStatus, findChats, removeAlerts, saveAlerts, testAlert } from './telegram.js';
import { mailRoutes } from './mail.js';
import { customerRoutes, listCustomers, removeCustomer } from './customers.js';
import { pushRoutes } from './push.js';
import { SITE } from './site.js';

async function admin(request, env, path) {
  const { method } = request;
  if (method !== 'GET') sameOrigin(request);
  const route = `${method} ${path}`;
  if (route === 'GET /status') return status(request, env);
  if (route === 'POST /setup') return setup(request, env);
  if (route === 'POST /login') return login(request, env);
  if (route === 'POST /logout') return logout(request, env);
  await needAdmin(request, env);
  if (route === 'POST /password') return changePassword(request, env);
  if (route === 'GET /content') return adminContent(env);
  if (route === 'POST /content') return publish(request, env);
  if (route === 'POST /photo') return savePhoto(request, env);
  if (route === 'GET /orders') return listOrders(request, env);
  if (route === 'GET /customers') return listCustomers(request, env);
  if (route === 'DELETE /customer') return removeCustomer(request, env);
  if (route === 'GET /telegram') return alertStatus(env);
  if (route === 'POST /telegram') return saveAlerts(request, env);
  if (route === 'DELETE /telegram') return removeAlerts(request, env);
  if (route === 'POST /telegram/chats') return findChats(request, env);
  if (route === 'POST /telegram/test') return testAlert(request, env);
  const [, area, call] = path.match(/^\/(push|mail)(?:\/(test))?$/) || [];
  if (area === 'push') return pushRoutes(call || '', request, env);
  if (area === 'mail') return mailRoutes(call || '', request, env, prove);
  const order = path.match(/^\/orders\/([A-Z]{1,6}-\d{4,12})$/);
  if (order && (method === 'PATCH' || method === 'DELETE')) return changeOrder(request, env, order[1]);
  throw new Refuse(404, 'not-found');
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (path === SITE.contentFile.path && request.method === 'GET') return await contentFile(request, env);
      if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);
      if (path.startsWith('/api/admin/')) return await admin(request, env, path.slice(10));
      if (path.startsWith('/api/customer/')) { if (request.method !== 'GET') sameOrigin(request); return await customerRoutes(path.slice(14), request, env, ctx); }
      if (path === '/api/order' && request.method === 'POST') return await placeOrder(request, env, ctx);
      const photo = path.match(/^\/api\/photo\/([a-f0-9]{32})$/);
      if (photo && request.method === 'GET') return await getPhoto(request, env, ctx, photo[1]);
      throw new Refuse(404, 'not-found');
    } catch (error) {
      if (error instanceof Refuse) return json({ ok: false, error: error.code, ...error.extra }, error.status);
      console.error('request failed', path, error?.message);
      return json({ ok: false, error: 'server' }, 500);
    }
  },
  async scheduled(event, env, ctx) { ctx.waitUntil(sweep(env)); },
};
