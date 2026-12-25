// Google measurement IDs, set in the admin (Settings, "Google measurement"). Empty means off: the
// site then asks Google for nothing. The content cleaner and the admin use the same rules.
export const TRACKING_KEYS = ['gaId', 'adsId', 'adsOrderLabel', 'adsContactLabel'];
const SHAPES = { gaId: /^G-[A-Z0-9]{4,20}$/, adsId: /^AW-[0-9]{5,20}$/, adsOrderLabel: /^[A-Za-z0-9_-]{4,64}$/, adsContactLabel: /^[A-Za-z0-9_-]{4,64}$/ };
export const trackingOk = (key, value) => value === '' || (typeof value === 'string' && SHAPES[key].test(value));
export const cleanTracking = (raw) => Object.fromEntries(TRACKING_KEYS.map((key) => [key, trackingOk(key, raw?.[key]) ? raw[key] : '']));
export const trackingOn = (settings) => Boolean(settings.tracking?.gaId || settings.tracking?.adsId);
