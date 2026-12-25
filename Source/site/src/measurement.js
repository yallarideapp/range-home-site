// Google Analytics and Google Ads conversions, only after the visitor agrees.
// Nothing is asked of Google until the visitor taps Accept. With no IDs in the admin, or after
// "No thanks", there are no requests at all. Only the hosted site measures, never the portable
// demo. What is sent: the order number, products and total. Never a name, number or address.
import { trackingOn } from '../../shared/tracking.js';
import { db } from './store.js';

const DENIED = { ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
const GRANTED = { ad_storage: 'granted', analytics_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'denied' };

export function createMeasurement({ enabled, settings, text }) {
  let loaded = false;
  let asking = false; // the footer link opened the question again
  const ids = () => settings().tracking;
  const active = () => enabled && trackingOn(settings());
  function gtag() { window.dataLayer.push(arguments); } // Google's tag reads `arguments`, not an array
  function load() {
    if (loaded || !active()) return;
    const { gaId, adsId } = ids();
    window.dataLayer = window.dataLayer || [];
    gtag('consent', 'default', DENIED);
    gtag('consent', 'update', GRANTED);
    gtag('js', new Date());
    if (gaId) gtag('config', gaId);
    if (adsId) gtag('config', adsId);
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId || adsId)}`;
    document.head.appendChild(script);
    loaded = true;
  }
  const lead = (method) => {
    if (!loaded) return;
    gtag('event', 'generate_lead', { method });
    if (ids().adsId && ids().adsContactLabel) gtag('event', 'conversion', { send_to: `${ids().adsId}/${ids().adsContactLabel}` });
  };
  const api = {
    active,
    // Drawn inside the page with every drawing, so it follows the language.
    banner() {
      if (!active() || (db.get('consent', '') && !asking)) return '';
      return `<div class="consent-banner" role="region" aria-label="${text('consent.label')}"><p>${text('consent.text')} <a href="#/privacy">${text('footer.privacy')}</a></p><div><button class="btn btn-brand" type="button" data-act="consent" data-v="granted">${text('consent.yes')}</button><button class="btn btn-line" type="button" data-act="consent" data-v="denied">${text('consent.no')}</button></div></div>`;
    },
    ask() { asking = true; },
    choose(value) {
      asking = false; db.set('consent', value);
      if (value === 'granted') { if (loaded) gtag('consent', 'update', GRANTED); else load(); } else if (loaded) gtag('consent', 'update', DENIED);
    },
    start() { if (db.get('consent', '') === 'granted') load(); },
    order(o) {
      if (!loaded) return;
      const value = o.total / 1000;
      gtag('event', 'purchase', { transaction_id: o.no, value, currency: 'JOD', items: o.lines.map((l) => ({ item_id: l.id, item_name: l.en, quantity: l.qty, price: l.unit / 1000 })) });
      if (ids().adsId && ids().adsOrderLabel) gtag('event', 'conversion', { send_to: `${ids().adsId}/${ids().adsOrderLabel}`, value, currency: 'JOD', transaction_id: o.no });
    },
    link(href) { if (/^https:\/\/wa\.me\//.test(href)) lead('whatsapp'); else if (/^tel:/.test(href)) lead('phone'); },
  };
  // Measuring must never break the shop.
  for (const k of ['ask', 'choose', 'start', 'order', 'link']) { const fn = api[k]; api[k] = (...a) => { try { fn(...a); } catch (error) { console.error('measurement', error); } }; }
  return api;
}
