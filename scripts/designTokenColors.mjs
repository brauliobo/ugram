/**
 * Canonical color-token maps, validator, and deterministic codemod helper
 * imported by `scripts/check-design-tokens.mjs`.
 *
 * Every `--ds-*` token emitted here MUST be defined in
 * `src/scss/components/_colorTokens.scss` (imported via `_tokens.scss`).
 */

const BLACK_ALPHA_TO_TOKEN = new Map([
  [5, 'var(--ds-black-05)'],
  [6, 'var(--ds-black-06)'],
  [8, 'var(--ds-black-08)'],
  [10, 'var(--ds-black-10)'],
  [12, 'var(--ds-black-12)'],
  [14, 'var(--ds-black-14)'],
  [15, 'var(--ds-black-15)'],
  [16, 'var(--ds-black-16)'],
  [18, 'var(--ds-black-18)'],
  [20, 'var(--ds-black-20)'],
  [22, 'var(--ds-black-22)'],
  [24, 'var(--ds-black-24)'],
  [25, 'var(--ds-black-25)'],
  [28, 'var(--ds-black-28)'],
  [30, 'var(--ds-black-30)'],
  [32, 'var(--ds-black-32)'],
  [35, 'var(--ds-black-35)'],
  [38, 'var(--ds-black-38)'],
  [40, 'var(--ds-black-40)'],
  [45, 'var(--ds-black-45)'],
  [48, 'var(--ds-black-48)'],
  [50, 'var(--ds-black-50)'],
  [55, 'var(--ds-black-55)'],
  [60, 'var(--ds-black-60)'],
  [65, 'var(--ds-black-65)'],
  [70, 'var(--ds-black-70)'],
  [72, 'var(--ds-black-72)'],
  [74, 'var(--ds-black-74)'],
  [75, 'var(--ds-black-75)'],
  [80, 'var(--ds-black-80)'],
  [88, 'var(--ds-black-88)'],
  [90, 'var(--ds-black-90)'],
  [95, 'var(--ds-black-95)']
]);

const WHITE_ALPHA_TO_TOKEN = new Map([
  [2.5, 'var(--ds-white-03)'],
  [4, 'var(--ds-white-04)'],
  [5, 'var(--ds-white-05)'],
  [6, 'var(--ds-white-06)'],
  [8, 'var(--ds-white-08)'],
  [10, 'var(--ds-white-10)'],
  [12, 'var(--ds-white-12)'],
  [14, 'var(--ds-white-14)'],
  [15, 'var(--ds-white-15)'],
  [16, 'var(--ds-white-16)'],
  [18, 'var(--ds-white-18)'],
  [20, 'var(--ds-white-20)'],
  [24, 'var(--ds-white-24)'],
  [30, 'var(--ds-white-30)'],
  [38, 'var(--ds-white-38)'],
  [40, 'var(--ds-white-40)'],
  [50, 'var(--ds-white-50)'],
  [60, 'var(--ds-white-60)'],
  [68, 'var(--ds-white-68)'],
  [70, 'var(--ds-white-70)'],
  [75, 'var(--ds-white-75)'],
  [78, 'var(--ds-white-78)'],
  [80, 'var(--ds-white-80)'],
  [90, 'var(--ds-white-90)'],
  [95, 'var(--ds-white-95)']
]);

const HEX_TO_TOKEN = new Map([
  // Pure primitives
  ['#ffffff', 'var(--ds-color-white)'],
  ['#000000', 'var(--ds-color-black)'],
  ['#00000000', 'transparent'],

  // Neutral grays
  ['#f1f3f4', 'var(--ds-color-gray-50)'],
  ['#efefef', 'var(--ds-color-gray-100)'],
  ['#d2d5d7', 'var(--ds-color-gray-200)'],
  ['#aaaaaa', 'var(--ds-color-gray-300)'],
  ['#a3adb6', 'var(--ds-color-gray-350)'],
  ['#9ba0a5', 'var(--ds-color-gray-400)'],
  ['#8d969c', 'var(--ds-color-gray-450)'],
  ['#808080', 'var(--ds-color-gray-500)'],
  ['#717579', 'var(--ds-color-gray-550)'],
  ['#707579', 'var(--ds-color-gray-600)'],
  ['#3e3f3f', 'var(--ds-color-gray-700)'],
  ['#333333', 'var(--ds-color-gray-750)'],
  ['#2f2f2f', 'var(--ds-color-gray-800)'],
  ['#2b2b2b', 'var(--ds-color-gray-825)'],
  ['#262626', 'var(--ds-color-gray-850)'],
  ['#212121', 'var(--ds-color-gray-900)'],
  ['#202124', 'var(--ds-color-gray-925)'],
  ['#111111', 'var(--ds-color-gray-950)'],

  // Dark viewer, story & profile chrome
  ['#070b10', 'var(--ds-viewer-bg-deepest)'],
  ['#0b1118', 'var(--ds-viewer-bg-call)'],
  ['#0b1119', 'var(--ds-viewer-bg)'],
  ['#172331', 'var(--ds-viewer-surface)'],
  ['#17212b', 'var(--ds-viewer-surface-alt)'],
  ['#18222d', 'var(--ds-viewer-surface-call)'],
  ['#1d2b38', 'var(--ds-viewer-surface-card)'],
  ['#1f2937', 'var(--ds-viewer-surface-panel)'],
  ['#1f2d3a', 'var(--ds-viewer-surface-elevated)'],
  ['#263747', 'var(--ds-viewer-surface-hover)'],
  ['#2c4057', 'var(--ds-viewer-surface-border)'],
  ['#c5d0dc', 'var(--ds-viewer-text-primary)'],
  ['#b7c5d5', 'var(--ds-viewer-text-secondary)'],
  ['#a6b5c7', 'var(--ds-viewer-text-muted)'],
  ['#939fa9', 'var(--ds-viewer-text-subtle)'],
  ['#8fa4bb', 'var(--ds-viewer-text-dim)'],
  ['#8d99a8', 'var(--ds-viewer-text-faint)'],
  ['#8599aa', 'var(--ds-viewer-text-slate)'],
  ['#536981', 'var(--ds-viewer-text-slate-dark)'],

  // Chart palette
  ['#242e3e', 'var(--ds-chart-surface-dark)'],
  ['#767c85', 'var(--ds-chart-muted)'],
  ['#108be3', 'var(--ds-chart-blue)'],
  ['#48aaf0', 'var(--ds-chart-blue-light)'],
  ['#e53e3e', 'var(--ds-chart-danger)'],

  // Premium, boost & violet/magenta
  ['#202a58', 'var(--ds-premium-indigo-deep)'],
  ['#30215b', 'var(--ds-premium-violet-deep)'],
  ['#485ac2', 'var(--ds-premium-indigo)'],
  ['#4b2b83', 'var(--ds-premium-purple-dark)'],
  ['#6c93ff', 'var(--ds-premium-blue)'],
  ['#766ee9', 'var(--ds-premium-indigo-bright)'],
  ['#8774e1', 'var(--ds-premium-accent)'],
  ['#8b60fa', 'var(--ds-premium-purple)'],
  ['#8f77ff', 'var(--ds-premium-violet-mid)'],
  ['#9377ff', 'var(--ds-premium-violet-soft)'],
  ['#976fff', 'var(--ds-premium-violet)'],
  ['#a767ff', 'var(--ds-premium-violet-bright)'],
  ['#a78bfa', 'var(--ds-premium-lavender)'],
  ['#ac64f3', 'var(--ds-premium-orchid)'],
  ['#c36eff', 'var(--ds-premium-orchid-bright)'],
  ['#c4b5fd', 'var(--ds-premium-lavender-light)'],
  ['#c564f3', 'var(--ds-premium-magenta-light)'],
  ['#db5c9d', 'var(--ds-premium-rose)'],
  ['#df44b8', 'var(--ds-premium-magenta)'],
  ['#df69d1', 'var(--ds-premium-pink)'],
  ['#e46ace', 'var(--ds-premium-pink-bright)'],

  // Stars, gold & amber
  ['#fff6e3', 'var(--ds-star-cream)'],
  ['#ffe390', 'var(--ds-star-yellow-pale)'],
  ['#fed85a', 'var(--ds-star-yellow)'],
  ['#ffd764', 'var(--ds-star-gold-pale)'],
  ['#ffd55d', 'var(--ds-star-gold-soft)'],
  ['#ffcd3a', 'var(--ds-star-gold)'],
  ['#ffbf3e', 'var(--ds-star-gold-warm)'],
  ['#ffbc2e', 'var(--ds-star-gold-bright)'],
  ['#ffb743', 'var(--ds-star-amber-soft)'],
  ['#ffaa00', 'var(--ds-star-amber)'],
  ['#fab624', 'var(--ds-star-amber-mid)'],
  ['#f69a36', 'var(--ds-star-orange-soft)'],
  ['#f0db56', 'var(--ds-star-yellow-video)'],
  ['#fb8c00', 'var(--ds-star-orange-vivid)'],
  ['#ed9e00', 'var(--ds-star-amber-deep)'],
  ['#ea8a01', 'var(--ds-star-orange-deep)'],
  ['#e98111', 'var(--ds-star-orange-burnt)'],
  ['#e88011', 'var(--ds-star-orange-warm)'],
  ['#e78510', 'var(--ds-star-orange-dark)'],
  ['#e58e0d', 'var(--ds-star-amber-dark)'],
  ['#d08a31', 'var(--ds-star-bronze)'],
  ['#ffbb2d33', 'var(--ds-amber-20-soft)'],
  ['#ffbb2d50', 'var(--ds-gold-31)'],

  // Blues, cyans & call/media accents
  ['#154e5b', 'var(--ds-color-teal-deep)'],
  ['#1b5560', 'var(--ds-color-teal-dark)'],
  ['#1f6c75', 'var(--ds-color-teal-mid)'],
  ['#273957', 'var(--ds-color-navy-card)'],
  ['#00a3b4', 'var(--ds-color-cyan-dark)'],
  ['#00b1c0', 'var(--ds-color-cyan)'],
  ['#2bceff', 'var(--ds-color-cyan-bright)'],
  ['#8edeff', 'var(--ds-color-sky-300)'],
  ['#6ed2ff', 'var(--ds-color-sky-400)'],
  ['#5caffa', 'var(--ds-color-sky-500)'],
  ['#53b7f5', 'var(--ds-color-sky-550)'],
  ['#50abff', 'var(--ds-color-sky-600)'],
  ['#007aff', 'var(--ds-color-blue-ios)'],
  ['#0976e3', 'var(--ds-color-blue-call)'],
  ['#3851eb', 'var(--ds-color-blue-royal)'],
  ['#3478f6', 'var(--ds-color-blue-vivid)'],
  ['#34a4fc', 'var(--ds-color-blue-bright)'],
  ['#3da1fd', 'var(--ds-color-blue-story)'],
  ['#408acf', 'var(--ds-color-blue-deep)'],
  ['#40a7e3', 'var(--ds-color-blue-tg)'],
  ['#4588e3', 'var(--ds-color-blue-rtmp)'],
  ['#4eabf8', 'var(--ds-color-blue-light)'],
  ['#57a4fe', 'var(--ds-color-blue-admin)'],
  ['#5983c0', 'var(--ds-color-blue-steel)'],
  ['#60a5e9', 'var(--ds-color-blue-viewer)'],
  ['#60a5fa', 'var(--ds-color-blue-soft)'],

  // Status greens
  ['#26962f', 'var(--ds-color-green-deep)'],
  ['#30b73b', 'var(--ds-color-green-story)'],
  ['#34c76f', 'var(--ds-color-green-unread)'],
  ['#3ba748', 'var(--ds-color-green-pay)'],
  ['#43a047', 'var(--ds-color-green-doc)'],
  ['#4ab221', 'var(--ds-color-green-gift)'],
  ['#4d9f4c', 'var(--ds-color-green-mic-hover)'],
  ['#4fae4e', 'var(--ds-color-green-verified)'],
  ['#52ce5d', 'var(--ds-color-green-call)'],
  ['#54b655', 'var(--ds-color-green-mic)'],
  ['#55df61', 'var(--ds-color-green-bright)'],
  ['#88d93a', 'var(--ds-color-green-lime)'],
  ['#00cb47', 'var(--ds-color-green-active)'],

  // Status reds
  ['#df3f40', 'var(--ds-color-red-doc)'],
  ['#e04f5f', 'var(--ds-color-red-soft)'],
  ['#e81123', 'var(--ds-color-red-win)'],
  ['#ea3323', 'var(--ds-color-red-live)'],
  ['#ed1c26', 'var(--ds-color-red-gift)'],
  ['#f05459', 'var(--ds-color-red-call)'],
  ['#ff3b30', 'var(--ds-color-red-ios)'],
  ['#ff5364', 'var(--ds-color-red-profile)'],
  ['#ff5b54', 'var(--ds-color-red-coral)'],
  ['#ff8c8c', 'var(--ds-color-red-light)'],
  ['#ff9b9b', 'var(--ds-color-red-pastel)']
]);

const RGB_KEY_TO_TOKEN = new Map([
  ['127,127,127@12', 'var(--ds-gray-12)'],
  ['127,127,127@14', 'var(--ds-gray-14)'],
  ['127,127,127@18', 'var(--ds-gray-18)'],
  ['127,127,127@35', 'var(--ds-gray-35)'],
  ['128,128,128@100', 'var(--ds-color-gray-500)'],
  ['112,117,121@20', 'var(--ds-muted-20)'],
  ['112,117,121@30', 'var(--ds-muted-30)'],
  ['155,160,165@40', 'var(--ds-muted-40)'],
  ['33,33,33@0', 'var(--ds-surface-dark-00)'],
  ['33,33,33@65', 'var(--ds-surface-dark-65)'],
  ['29,29,29@74', 'var(--ds-tooltip-bg-dark)'],
  ['45,45,45@74', 'var(--ds-tooltip-bg-night)'],
  ['16,35,47@14', 'var(--ds-scrim-slate-14)'],
  ['16,35,47@15', 'var(--ds-scrim-slate-15)'],
  ['4,9,15@92', 'var(--ds-viewer-backdrop)'],
  ['35,48,63@88', 'var(--ds-viewer-control-bg)'],
  ['183,197,213@16', 'var(--ds-viewer-border-subtle)'],
  ['23,37,50@90', 'var(--ds-profile-surface-90)'],
  ['31,44,56@86', 'var(--ds-profile-surface-86)'],
  ['139,92,246@24', 'var(--ds-violet-24)'],
  ['139,92,246@25', 'var(--ds-violet-25)'],
  ['255,188,46@20', 'var(--ds-gold-20)'],
  ['208,138,49@20', 'var(--ds-amber-20)'],
  ['142,222,255@100', 'var(--ds-color-sky-300)'],
  ['142,222,255@7.5', 'var(--ds-sky-08)'],
  ['56,163,89@100', 'var(--ds-color-editor-brush-green)'],
  ['40,167,69@100', 'var(--ds-diff-add)'],
  ['40,167,69@70', 'var(--ds-diff-add-70)'],
  ['40,167,69@50', 'var(--ds-diff-add-50)'],
  ['40,167,69@20', 'var(--ds-diff-add-20)'],
  ['255,0,0@5', 'var(--ds-danger-05)'],
  ['220,70,70@100', 'var(--ds-call-danger)'],
  ['220,70,70@15', 'var(--ds-call-danger-15)'],
  ['220,53,69@100', 'var(--ds-diff-del)'],
  ['220,53,69@70', 'var(--ds-diff-del-70)'],
  ['220,53,69@50', 'var(--ds-diff-del-50)'],
  ['220,53,69@20', 'var(--ds-diff-del-20)']
]);

const HSL_TO_TOKEN = new Map([
  ['hsla(85.5319, 36.9171%, 40.402%, .4)', 'var(--ds-message-highlight-bg)'],
  ['hsla(85.5319, 36.9171%, 40.402%, 0.4)', 'var(--ds-message-highlight-bg)'],
  ['hsl(0 100% 50%)', 'var(--ds-hue-0)'],
  ['hsl(45 100% 50%)', 'var(--ds-hue-45)'],
  ['hsl(90 100% 50%)', 'var(--ds-hue-90)'],
  ['hsl(135 100% 50%)', 'var(--ds-hue-135)'],
  ['hsl(180 100% 50%)', 'var(--ds-hue-180)'],
  ['hsl(225 100% 50%)', 'var(--ds-hue-225)'],
  ['hsl(270 100% 50%)', 'var(--ds-hue-270)'],
  ['hsl(315 100% 50%)', 'var(--ds-hue-315)'],
  ['hsl(360 100% 50%)', 'var(--ds-hue-360)']
]);

const NON_COLOR_KEYWORD_PROPS = new Set([
  'font-weight',
  'white-space',
  'text-wrap',
  'mix-blend-mode',
  'background-blend-mode',
  'isolation',
  'cursor',
  'display',
  'position',
  'text-transform',
  'font-style',
  'font-variant',
  'list-style-type',
  'writing-mode',
  'direction',
  'pointer-events',
  'user-select',
  'visibility',
  'overflow',
  'overflow-x',
  'overflow-y',
  'object-fit',
  'box-sizing',
  'float',
  'clear',
  'appearance',
  '-webkit-appearance',
  'resize',
  'scroll-behavior',
  'scroll-snap-type',
  'scroll-snap-align',
  'will-change',
  'contain',
  'touch-action'
]);

const RGB_TRIPLE_TO_TOKEN = new Map([
  ['0,0,0', 'var(--ds-color-black-rgb)'],
  ['255,255,255', 'var(--ds-color-white-rgb)'],
  ['84,190,97', 'var(--ds-color-green-pay-rgb)']
]);

const RGB_VAR_ALPHA_RE = /\b(rgba?)\s*\(\s*(\d+(?:\.\d+)?)\s*(?:,\s*|\s+)(\d+(?:\.\d+)?)\s*(?:,\s*|\s+)(\d+(?:\.\d+)?)\s*(?:,|\/)\s*(var\([^)]+\))\s*\)/gi;
const RGB_CALL_RE = /\b(rgba?)\s*\(([^()]*)\)/gi;
const HSL_CALL_RE = /\b(hsla?)\s*\(([^()]*)\)/gi;
const HEX_LITERAL_RE = /(?<![a-zA-Z0-9_-])#([0-9a-fA-F]{3,8})\b/g;
const BW_KEYWORD_RE = /(?<![a-zA-Z0-9_-])(white|black)(?![a-zA-Z0-9_-])/gi;

function nearestAlphaToken(pct, map) {
  if(map.has(pct)) return map.get(pct);
  let bestKey = null;
  let bestDiff = Infinity;
  for(const key of map.keys()) {
    const diff = Math.abs(key - pct);
    if(diff < bestDiff) {
      bestDiff = diff;
      bestKey = key;
    }
  }
  return bestKey !== null ? map.get(bestKey) : null;
}

function normalizeHex(rawHex) {
  const lower = rawHex.toLowerCase();
  if(lower.length === 4) {
    return `#${lower[1]}${lower[1]}${lower[2]}${lower[2]}${lower[3]}${lower[3]}`;
  }
  if(lower.length === 5) {
    return `#${lower[1]}${lower[1]}${lower[2]}${lower[2]}${lower[3]}${lower[3]}${lower[4]}${lower[4]}`;
  }
  if(lower.length === 7 || lower.length === 9) {
    return lower;
  }
  return null;
}

function parseAlpha(alphaStr) {
  if(alphaStr === undefined || alphaStr === '') return 1;
  const trimmed = alphaStr.trim();
  let a = trimmed.endsWith('%') ? Number(trimmed.slice(0, -1)) / 100 : Number(trimmed);
  if(!Number.isFinite(a)) return null;
  if(a > 1) a = 1; // handle legacy rgba(0, 0, 0, 255)
  if(a < 0) a = 0;
  return a;
}

function hexToRgbChannels(normHex) {
  if(!normHex || (normHex.length !== 7 && normHex.length !== 9)) return null;
  const r = parseInt(normHex.slice(1, 3), 16);
  const g = parseInt(normHex.slice(3, 5), 16);
  const b = parseInt(normHex.slice(5, 7), 16);
  const a = normHex.length === 9 ? parseInt(normHex.slice(7, 9), 16) / 255 : 1;
  return {r, g, b, a};
}

function rgbChannelsToHex(r, g, b) {
  const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function mapRgbaToToken(r, g, b, a) {
  if(a <= 0) return 'transparent';
  const pct = Math.round(a * 1000) / 10;
  if(r === 0 && g === 0 && b === 0) {
    if(a >= 1) return 'var(--ds-color-black)';
    return nearestAlphaToken(pct, BLACK_ALPHA_TO_TOKEN);
  }
  if(r === 255 && g === 255 && b === 255) {
    if(a >= 1) return 'var(--ds-color-white)';
    return nearestAlphaToken(pct, WHITE_ALPHA_TO_TOKEN);
  }
  const key = `${Math.round(r)},${Math.round(g)},${Math.round(b)}@${pct}`;
  if(RGB_KEY_TO_TOKEN.has(key)) return RGB_KEY_TO_TOKEN.get(key);
  if(a >= 1) {
    const asHex = rgbChannelsToHex(r, g, b);
    if(HEX_TO_TOKEN.has(asHex)) return HEX_TO_TOKEN.get(asHex);
  }
  return null;
}

function mapHexToToken(rawHex) {
  const norm = normalizeHex(rawHex);
  if(!norm) return null;
  if(HEX_TO_TOKEN.has(norm)) return HEX_TO_TOKEN.get(norm);
  if(norm.length === 9) {
    const ch = hexToRgbChannels(norm);
    if(ch) return mapRgbaToToken(ch.r, ch.g, ch.b, ch.a);
  }
  return null;
}

function parseRgbArgs(args) {
  const trimmed = args.trim();
  // Sass 2-argument form: rgba(#fff, .5) or rgba(white, .5) or rgba(black, .5)
  const sassTwoArg = trimmed.match(/^(#[0-9a-fA-F]{3,8}|white|black)\s*,\s*(\d*\.?\d+%?)$/i);
  if(sassTwoArg) {
    const base = sassTwoArg[1].toLowerCase();
    const a = parseAlpha(sassTwoArg[2]);
    if(a === null) return null;
    if(base === 'white') return {r: 255, g: 255, b: 255, a};
    if(base === 'black') return {r: 0, g: 0, b: 0, a};
    const norm = normalizeHex(base);
    const ch = hexToRgbChannels(norm);
    if(!ch) return null;
    return {r: ch.r, g: ch.g, b: ch.b, a};
  }
  // Standard comma form: r, g, b [, a]
  const commaM = trimmed.match(/^(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d*\.?\d+%?))?$/);
  if(commaM) {
    const a = parseAlpha(commaM[4]);
    if(a === null) return null;
    return {r: Number(commaM[1]), g: Number(commaM[2]), b: Number(commaM[3]), a};
  }
  // CSS Color 4 slash form: r g b [/ a]
  const slashM = trimmed.match(/^(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)(?:\s*\/\s*(\d*\.?\d+%?))?$/);
  if(slashM) {
    const a = parseAlpha(slashM[4]);
    if(a === null) return null;
    return {r: Number(slashM[1]), g: Number(slashM[2]), b: Number(slashM[3]), a};
  }
  return null;
}

export function transformColorDeclarationValue(lowerProp, maskedValue, {fix = false} = {}) {
  let hadViolation = false;
  let replacements = 0;

  // 0. Raw numeric RGB channels combined with a CSS var() alpha: rgba(0, 0, 0, var(--opacity))
  let working = maskedValue.replace(RGB_VAR_ALPHA_RE, (full, _fn, r, g, b, alphaVar) => {
    hadViolation = true;
    if(!fix) return full;
    const key = `${Math.round(Number(r))},${Math.round(Number(g))},${Math.round(Number(b))}`;
    const rgbToken = RGB_TRIPLE_TO_TOKEN.get(key);
    if(!rgbToken) return full;
    replacements++;
    return `rgba(${rgbToken}, ${alphaVar})`;
  });

  // 1. Raw rgb(...) / rgba(...) and Sass rgba(#hex|white|black, alpha)
  working = working.replace(RGB_CALL_RE, (full, _fn, args) => {
    if(args.includes('var(') || args.includes('$') || args.includes('#{')) {
      return full;
    }
    const parsed = parseRgbArgs(args);
    if(!parsed) return full;
    hadViolation = true;
    if(!fix) return full;
    const mapped = mapRgbaToToken(parsed.r, parsed.g, parsed.b, parsed.a);
    if(!mapped) return full;
    replacements++;
    return mapped;
  });

  // 2. Raw hsl(...) / hsla(...)
  working = working.replace(HSL_CALL_RE, (full, fn, args) => {
    if(args.includes('var(') || args.includes('$') || args.includes('#{')) {
      return full;
    }
    hadViolation = true;
    if(!fix) return full;
    const norm = `${fn.toLowerCase()}(${args.trim().replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ')})`;
    const mapped = HSL_TO_TOKEN.get(norm);
    if(!mapped) return full;
    replacements++;
    return mapped;
  });

  // 3. Raw #hex literals (#rgb, #rgba, #rrggbb, #rrggbbaa)
  working = working.replace(HEX_LITERAL_RE, (full, digits) => {
    if(digits.length !== 3 && digits.length !== 4 && digits.length !== 6 && digits.length !== 8) {
      return full;
    }
    hadViolation = true;
    if(!fix) return full;
    const mapped = mapHexToToken(full);
    if(!mapped) return full;
    replacements++;
    return mapped;
  });

  // 4. Standalone CSS color keywords `white` / `black`
  if(!NON_COLOR_KEYWORD_PROPS.has(lowerProp)) {
    working = working.replace(BW_KEYWORD_RE, (full, kw) => {
      hadViolation = true;
      if(!fix) return full;
      replacements++;
      return kw.toLowerCase() === 'white' ? 'var(--ds-color-white)' : 'var(--ds-color-black)';
    });
  }

  return {
    nextValue: fix ? working : maskedValue,
    hadViolation,
    replacements
  };
}
