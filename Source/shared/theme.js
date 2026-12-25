// The site's look, as the admin's "Appearance" page can change it. Everything else (sand, lines,
// darker and lighter reds) is worked out from four colours, so any choice stays one family.
export const THEME = { brand: '#9c1c31', bg: '#fbf7f2', ink: '#2a191c', card: '#ffffff', corners: 'round', text: 'normal', logo: '' };
export const CORNERS = { round: ['18px', '12px', '999px'], soft: ['12px', '9px', '12px'], square: ['4px', '4px', '4px'] };
export const TEXT_SIZES = { normal: 1, large: 1.08 };

export const hexOk = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = (hex) => { const [r, g, b] = rgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
// How far apart two colours are for the eye: 1 is the same colour, 21 is black on white.
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
// a with this share of b in it
export const mix = (a, b, share) => { const [x, y] = [rgb(a), rgb(b)]; return `#${x.map((v, i) => Math.round(v + (y[i] - v) * share).toString(16).padStart(2, '0')).join('')}`; };

// Colours that would leave words hard to read are refused, in the admin and in the content cleaner.
// The answer names the pair at fault, or is '' when all is well.
export function themeProblem(t) {
  if (!['brand', 'bg', 'ink', 'card'].every((k) => hexOk(t[k]))) return 'hex';
  if (contrast(t.brand, '#ffffff') < 4.5) return 'brand';
  if (contrast(t.brand, t.bg) < 4 || contrast(t.brand, t.card) < 4) return 'brandOnBg';
  if (contrast(t.ink, t.bg) < 7 || contrast(t.ink, t.card) < 7) return 'ink';
  return '';
}
// The arrow of the lists, drawn in the main colour (a picture cannot read the stylesheet's colours).
const chevron = (hex) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%23${hex.slice(1)}' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m3.5 6 4.5 4.5L12.5 6'/%3E%3C/svg%3E")`;
// The stylesheet's variables for a theme. The shipped look answers {} and uses the stylesheet as it is.
export function themeVars(t) {
  const vars = {};
  if (t.brand !== THEME.brand) Object.assign(vars, { '--brand': t.brand, '--brand-deep': mix(t.brand, '#000000', 0.2), '--brand-tint': mix(t.card, t.brand, 0.1), '--brand-rgb': rgb(t.brand).join(), '--chevron': chevron(t.brand) });
  if (t.brand !== THEME.brand || t.bg !== THEME.bg) vars['--rose-rgb'] = rgb(mix(t.bg, t.brand, 0.1)).join();
  if (t.bg !== THEME.bg) Object.assign(vars, { '--bg': t.bg, '--sand': mix(t.bg, t.ink, 0.05), '--sand-2': mix(t.bg, t.ink, 0.12), '--line': mix(t.bg, t.ink, 0.09), '--bg-rgb': rgb(t.bg).join(), '--cream': mix(t.bg, '#ffffff', 0.4), '--cream-2': mix(t.bg, t.ink, 0.05) });
  if (t.ink !== THEME.ink) Object.assign(vars, { '--ink': t.ink, '--muted': mix(t.ink, t.bg, 0.3) });
  if (t.card !== THEME.card) vars['--card'] = t.card;
  if (t.corners !== THEME.corners) [vars['--r'], vars['--r-sm'], vars['--r-btn']] = CORNERS[t.corners];
  if (t.text !== THEME.text) vars['--fs'] = String(TEXT_SIZES[t.text]);
  return vars;
}
