// The opening screen: two doors in the store's red cover the page, with the store's logo on a
// plate across the middle, then slide apart. tools/build.mjs writes this markup into index.html,
// so it shows before any script runs; boot.js hides it for the rest of the visit, and app.js
// ("opening screen") opens the doors once the shop is ready.
import { splashMark, wordmark } from './icons.js';

export const SPLASH_NAME = { ar: 'رينج هوم', en: 'Range Home' };

// Each door carries the whole plate and shows only its own half, so the logo parts with the doors.
const door = (side) => `<div class="door door-${side}"><span class="door-frame"></span><span class="door-pull"></span><div class="door-plate"><span class="plate">${splashMark()}${wordmark('splash-name')}</span></div></div>`;
export const splashHTML = () => `<div class="splash" id="splash" aria-hidden="true">${door('left')}${door('right')}</div>`;
