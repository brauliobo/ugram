/**
 * Design-system token validator & deterministic codemod (`--fix`) for Ugram.
 * Ensures CSS/SCSS/Vue `<style>` blocks and static inline `style="..."` attributes
 * use canonical `--ds-*` tokens instead of raw `px`/`rem`/`em`/`ms`/`s` literals
 * and raw border shorthands.
 *
 * Usage:
 *   node scripts/check-design-tokens.mjs                  # check core Vue/component styles
 *   node scripts/check-design-tokens.mjs --all-scss       # check ALL .scss/.css/.vue across src/
 *   node scripts/check-design-tokens.mjs --all-scss --fix # deterministically tokenize all files
 *   node scripts/check-design-tokens.mjs --exclude=a,b    # temporarily exclude relative paths/prefixes
 */

import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {transformColorDeclarationValue} from './designTokenColors.mjs';
import {
  ensureResponsiveBreakpointImport,
  RADIUS_PROP_RE,
  transformPercentageDeclarationValue,
  transformResponsiveAtRuleHeader
} from './designTokenScales.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['vendor', 'tests', 'node_modules', 'scripts']);

export const SKIP_FILES = new Set([
  'src/scss/components/_tokens.scss',
  'src/scss/components/_colorTokens.scss',
  'src/scss/components/_percentageTokens.scss',
  'src/scss/base/_variables.scss',
  'src/scss/variables.scss',
  'src/scss/partials/_chatVariables.scss',
  'src/scss/mixins/_respondTo.scss'
]);

const SKIP_PROPS = new Set([
  'content',
  'font-family',
  'src',
  'unicode-range',
  'animation-name',
  'grid-area',
  'grid-template-areas',
  'counter-reset',
  'counter-increment',
  'quotes',
  'font-feature-settings',
  'font-variation-settings'
]);

// Font-weight literal / keyword -> --ds-weight-*
const FONT_WEIGHT_TO_TOKEN = new Map([
  ['100', 'var(--ds-weight-extralight)'],
  ['200', 'var(--ds-weight-extralight)'],
  ['300', 'var(--ds-weight-light)'],
  ['400', 'var(--ds-weight-regular)'],
  ['normal', 'var(--ds-weight-regular)'],
  ['500', 'var(--ds-weight-medium)'],
  ['600', 'var(--ds-weight-semibold)'],
  ['700', 'var(--ds-weight-bold)'],
  ['bold', 'var(--ds-weight-bold)'],
  ['800', 'var(--ds-weight-extrabold)'],
  ['900', 'var(--ds-weight-black)']
]);

const FONT_WEIGHT_TOKEN_RE = /\b(100|200|300|400|500|600|700|800|900|normal|bold)\b/gi;

function mapUnitlessLineHeightToToken(n) {
  if(n <= 1.05) return 'var(--ds-leading-none)';
  if(n <= 1.27) return 'var(--ds-leading-ratio-tight)';
  if(n <= 1.37) return 'var(--ds-leading-ratio-snug)';
  return 'var(--ds-leading-ratio-normal)';
}

function mapFractionalOpacityToToken(n) {
  if(n <= 0.01) return 'var(--ds-opacity-compositor-min)';
  if(n <= 0.11) return 'var(--ds-opacity-subtle)';
  if(n <= 0.18) return 'var(--ds-opacity-faint)';
  if(n <= 0.28) return 'var(--ds-opacity-low)';
  if(n <= 0.38) return 'var(--ds-opacity-dim)';
  if(n <= 0.48) return 'var(--ds-opacity-disabled)';
  if(n <= 0.58) return 'var(--ds-opacity-half)';
  if(n <= 0.68) return 'var(--ds-opacity-medium)';
  if(n <= 0.77) return 'var(--ds-opacity-soft)';
  if(n <= 0.84) return 'var(--ds-opacity-muted)';
  if(n <= 0.96) return 'var(--ds-opacity-high)';
  return 'var(--ds-opacity-compositor-max)';
}

const STANDALONE_NUMBER_RE = /^(\s*)((?:\d+\.?\d*|\.\d+))(\s*(?:!important)?\s*)$/i;

function transformLineHeightAndOpacityDeclarationValue(lowerProp, working, {fix = false} = {}) {
  if(lowerProp !== 'line-height' && lowerProp !== 'opacity') {
    return {nextValue: working, hadViolation: false, replacements: 0};
  }
  const match = STANDALONE_NUMBER_RE.exec(working);
  if(!match) {
    return {nextValue: working, hadViolation: false, replacements: 0};
  }
  const n = Number(match[2]);
  if(!Number.isFinite(n)) {
    return {nextValue: working, hadViolation: false, replacements: 0};
  }
  let mapped = null;
  if(lowerProp === 'line-height' && n > 0) {
    mapped = mapUnitlessLineHeightToToken(n);
  } else if(lowerProp === 'opacity' && n > 0 && n < 1) {
    mapped = mapFractionalOpacityToToken(n);
  }
  if(!mapped) {
    return {nextValue: working, hadViolation: false, replacements: 0};
  }
  if(!fix) {
    return {nextValue: working, hadViolation: true, replacements: 0};
  }
  return {
    nextValue: `${match[1]}${mapped}${match[3]}`,
    hadViolation: true,
    replacements: 1
  };
}

function transformFontWeightDeclarationValue(lowerProp, working, {fix = false} = {}) {
  if(lowerProp !== 'font-weight') {
    return {nextValue: working, hadViolation: false, replacements: 0};
  }
  let hadViolation = false;
  let replacements = 0;
  const nextValue = working.replace(FONT_WEIGHT_TOKEN_RE, (match, token, offset) => {
    // Do not match inside custom property names like --font-weight-bold
    const before = offset > 0 ? working[offset - 1] : '';
    const after = working[offset + match.length] || '';
    if(before === '-' || after === '-') {
      return match;
    }
    const mapped = FONT_WEIGHT_TO_TOKEN.get(token.toLowerCase());
    if(!mapped) return match;
    hadViolation = true;
    if(!fix) return match;
    replacements++;
    return mapped;
  });
  return {nextValue, hadViolation, replacements};
}

// Fine-grained spacing scale (0.5px .. 64px) -> --ds-space-*
const SPACE_PX_TO_TOKEN = new Map([
  [0.5, 'var(--ds-space-0-25)'],
  [1, 'var(--ds-space-px)'],
  [2, 'var(--ds-space-0-5)'],
  [3, 'var(--ds-space-0-75)'],
  [4, 'var(--ds-space-1)'],
  [5, 'var(--ds-space-1-25)'],
  [6, 'var(--ds-space-1-5)'],
  [7, 'var(--ds-space-1-75)'],
  [8, 'var(--ds-space-2)'],
  [9, 'var(--ds-space-2-25)'],
  [10, 'var(--ds-space-2-5)'],
  [12, 'var(--ds-space-3)'],
  [14, 'var(--ds-space-3-5)'],
  [16, 'var(--ds-space-4)'],
  [18, 'var(--ds-space-4-5)'],
  [20, 'var(--ds-space-5)'],
  [22, 'var(--ds-space-5-5)'],
  [24, 'var(--ds-space-6)'],
  [26, 'var(--ds-space-6-5)'],
  [28, 'var(--ds-space-7)'],
  [30, 'var(--ds-space-7-5)'],
  [32, 'var(--ds-space-8)'],
  [34, 'var(--ds-space-8-5)'],
  [36, 'var(--ds-space-9)'],
  [38, 'var(--ds-space-9-5)'],
  [40, 'var(--ds-space-10)'],
  [42, 'var(--ds-space-10-5)'],
  [44, 'var(--ds-space-11)'],
  [46, 'var(--ds-space-11-5)'],
  [48, 'var(--ds-space-12)'],
  [50, 'var(--ds-space-12-5)'],
  [52, 'var(--ds-space-13)'],
  [54, 'var(--ds-space-13-5)'],
  [56, 'var(--ds-space-14)'],
  [58, 'var(--ds-space-14-5)'],
  [60, 'var(--ds-space-15)'],
  [62, 'var(--ds-space-15-5)'],
  [64, 'var(--ds-space-16)']
]);

// Layout & container size scale (> 64px) -> --ds-size-*
const SIZE_PX_TO_TOKEN = new Map([
  [68, 'var(--ds-size-68)'],
  [72, 'var(--ds-size-72)'],
  [80, 'var(--ds-size-80)'],
  [84, 'var(--ds-size-84)'],
  [88, 'var(--ds-size-88)'],
  [92, 'var(--ds-size-92)'],
  [96, 'var(--ds-size-96)'],
  [100, 'var(--ds-size-100)'],
  [112, 'var(--ds-size-112)'],
  [120, 'var(--ds-size-120)'],
  [128, 'var(--ds-size-128)'],
  [136, 'var(--ds-size-136)'],
  [140, 'var(--ds-size-140)'],
  [144, 'var(--ds-size-144)'],
  [150, 'var(--ds-size-150)'],
  [160, 'var(--ds-size-160)'],
  [180, 'var(--ds-size-180)'],
  [192, 'var(--ds-size-192)'],
  [200, 'var(--ds-size-200)'],
  [240, 'var(--ds-size-240)'],
  [280, 'var(--ds-size-280)'],
  [320, 'var(--ds-size-320)'],
  [360, 'var(--ds-size-360)'],
  [384, 'var(--ds-size-384)'],
  [400, 'var(--ds-size-400)'],
  [420, 'var(--ds-size-420)'],
  [480, 'var(--ds-size-480)'],
  [512, 'var(--ds-size-512)'],
  [520, 'var(--ds-size-520)'],
  [600, 'var(--ds-size-600)'],
  [640, 'var(--ds-size-640)'],
  [672, 'var(--ds-size-672)'],
  [696, 'var(--ds-size-696)'],
  [720, 'var(--ds-size-720)'],
  [800, 'var(--ds-size-800)'],
  [960, 'var(--ds-size-960)'],
  [1024, 'var(--ds-size-1024)'],
  [1280, 'var(--ds-size-1280)']
]);

const BORDER_WIDTH_PX_TO_TOKEN = new Map([
  [1, 'var(--ds-border-width-hairline)'],
  [1.5, 'var(--ds-border-width-thin)'],
  [2, 'var(--ds-border-width-medium)'],
  [3, 'var(--ds-border-width-thick)'],
  [4, 'var(--ds-border-width-heavy)']
]);

const RADIUS_PX_TO_TOKEN = new Map([
  [2, 'var(--ds-radius-2xs)'],
  [4, 'var(--ds-radius-xs)'],
  [6, 'var(--ds-radius-sm)'],
  [8, 'var(--ds-radius-md)'],
  [10, 'var(--ds-radius-md-lg)'],
  [12, 'var(--ds-radius-lg)'],
  [14, 'var(--ds-radius-lg-xl)'],
  [16, 'var(--ds-radius-xl)'],
  [20, 'var(--ds-radius-2xl)'],
  [24, 'var(--ds-radius-3xl)'],
  [32, 'var(--ds-radius-4xl)']
]);

const TEXT_PX_TO_TOKEN = new Map([
  [10, 'var(--ds-text-2xs)'],
  [11, 'var(--ds-text-xs)'],
  [11.5, 'var(--ds-text-xs)'],
  [12, 'var(--ds-text-xs)'],
  [12.5, 'var(--ds-text-sm)'],
  [13, 'var(--ds-text-base)'],
  [13.5, 'var(--ds-text-base)'],
  [14, 'var(--ds-text-md)'],
  [14.5, 'var(--ds-text-lg)'],
  [15, 'var(--ds-text-md)'],
  [16, 'var(--ds-text-xl)'],
  [18, 'var(--ds-text-xl-lg)'],
  [20, 'var(--ds-text-2xl)'],
  [22, 'var(--ds-text-2xl)'],
  [24, 'var(--ds-text-3xl)'],
  [28, 'var(--ds-text-4xl)'],
  [32, 'var(--ds-text-5xl)'],
  [40, 'var(--ds-text-6xl)'],
  [48, 'var(--ds-text-7xl)']
]);

const LEADING_PX_TO_TOKEN = new Map([
  [14, 'var(--ds-leading-tight)'],
  [15, 'var(--ds-leading-tight)'],
  [16, 'var(--ds-leading-tight)'],
  [18, 'var(--ds-leading-snug)'],
  [19, 'var(--ds-leading-normal)'],
  [20, 'var(--ds-leading-relaxed)'],
  [20.5, 'var(--ds-leading-message)'],
  [21, 'var(--ds-leading-message)'],
  [22, 'var(--ds-leading-heading)'],
  [24, 'var(--ds-leading-heading)'],
  [25, 'var(--ds-leading-display)'],
  [28, 'var(--ds-leading-xl)'],
  [32, 'var(--ds-leading-2xl)']
]);

const DURATION_MS_TO_TOKEN = new Map([
  [50, 'var(--ds-duration-instant)'],
  [100, 'var(--ds-duration-xs)'],
  [120, 'var(--ds-duration-fast)'],
  [140, 'var(--ds-duration-normal)'],
  [200, 'var(--ds-duration-md)'],
  [250, 'var(--ds-duration-slow)'],
  [300, 'var(--ds-duration-slower)'],
  [400, 'var(--ds-duration-xl)'],
  [500, 'var(--ds-duration-2xl)'],
  [1000, 'var(--ds-duration-long)'],
  [1500, 'var(--ds-duration-xlong)'],
  [2000, 'var(--ds-duration-ambient)'],
  [3200, 'var(--ds-duration-ambient-slow)'],
  [5000, 'var(--ds-duration-ambient-long)']
]);

const TRACKING_EM_TO_TOKEN = new Map([
  [-0.035, 'var(--ds-tracking-tighter)'],
  [-0.01, 'var(--ds-tracking-tight)'],
  [0.005, 'var(--ds-tracking-hairline)'],
  [0.01, 'var(--ds-tracking-subtle)'],
  [0.015, 'var(--ds-tracking-snug)'],
  [0.02, 'var(--ds-tracking-normal)'],
  [0.04, 'var(--ds-tracking-wide)']
]);

const EM_TO_TOKEN = new Map([
  [0.125, 'var(--ds-em-xs)'],
  [0.25, 'var(--ds-em-sm)'],
  [0.5, 'var(--ds-em-md)'],
  [0.75, 'var(--ds-em-lg)'],
  [1, 'var(--ds-em-1)'],
  [1.25, 'var(--ds-em-1-25)'],
  [1.5, 'var(--ds-em-1-5)'],
  [2, 'var(--ds-em-2)']
]);

const BLUR_PX_TO_TOKEN = new Map([
  [2, 'var(--ds-blur-xs)'],
  [4, 'var(--ds-blur-sm)'],
  [8, 'var(--ds-blur-md)'],
  [16, 'var(--ds-blur-lg)'],
  [24, 'var(--ds-blur-xl)'],
  [40, 'var(--ds-blur-2xl)']
]);

const SEMANTIC_BORDER_SHORTHANDS = [
  {re: /^(?:1px|0?\.0625rem)\s+solid\s+var\(--border-color\)$/i, token: 'var(--ds-border)'},
  {re: /^(?:1px|0?\.0625rem)\s+solid\s+var\(--ds-border-subtle\)$/i, token: 'var(--ds-border-subtle-line)'},
  {re: /^(?:1px|0?\.0625rem)\s+solid\s+var\(--ds-border-strong\)$/i, token: 'var(--ds-border-strong-line)'},
  {re: /^(?:1px|0?\.0625rem)\s+solid\s+transparent$/i, token: 'var(--ds-border-transparent)'},
  {re: /^(?:2px|0?\.125rem)\s+solid\s+transparent$/i, token: 'var(--ds-border-medium-transparent)'},
  {re: /^(?:2px|0?\.125rem)\s+solid\s+var\(--surface-color\)$/i, token: 'var(--ds-border-surface)'},
  {re: /^(?:2px|0?\.125rem)\s+solid\s+var\(--primary-color\)$/i, token: 'var(--ds-border-primary)'},
  {re: /^(?:2px|0?\.125rem)\s+solid\s+var\(--secondary-text-color\)$/i, token: 'var(--ds-border-secondary)'},
  {re: /^(?:1px|0?\.0625rem)\s+solid\s+var\(--ugram-shell-divider\)$/i, token: 'var(--ds-border-divider)'},
  {re: /^(?:1px|0?\.0625rem)\s+solid\s+var\(--input-border-color,\s*var\(--secondary-text-color\)\)$/i, token: 'var(--ds-border-input)'},
  {re: /^(?:1px|0?\.0625rem)\s+solid\s+var\(--input-search-border-color\)$/i, token: 'var(--ds-border-input-search)'}
];

const BORDER_SHORTHAND_PROP_RE = /^border(?:-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end))?$/i;
const BORDER_WIDTH_PROP_RE = /^(?:border(?:-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end))?(?:-width)?|outline(?:-width)?|column-rule(?:-width)?|stroke-width|text-decoration-thickness)$/i;
const BLUR_CALL_RE = /blur\(\s*(-?(?:\d+\.?\d*|\.\d+))(px|rem)\s*\)/gi;
const LITERAL_RE = /(?<![a-zA-Z0-9_.-])(-?(?:\d+\.?\d*|\.\d+))(px|rem|em|ms|s)(?![a-zA-Z0-9_-])/gi;

function nearestToken(value, map) {
  if(map.has(value)) return map.get(value);
  let bestKey = null;
  let bestDiff = Infinity;
  for(const key of map.keys()) {
    const diff = Math.abs(key - value);
    if(diff < bestDiff) {
      bestDiff = diff;
      bestKey = key;
    }
  }
  return bestKey !== null ? map.get(bestKey) : null;
}

function mapSpaceOrSize(absPx) {
  if(absPx >= 5000) return 'var(--ds-size-offscreen)';
  if(absPx <= 64) return nearestToken(absPx, SPACE_PX_TO_TOKEN);
  return nearestToken(absPx, SIZE_PX_TO_TOKEN);
}

function mapLiteralToToken(prop, rawNum, unit, {isHtmlBlock = false} = {}) {
  const n = Number(rawNum);
  if(!Number.isFinite(n) || n === 0) return null;
  const lowerUnit = unit.toLowerCase();
  const negative = n < 0;
  const absNum = Math.abs(n);

  // Durations (ms / s)
  if(lowerUnit === 'ms' || lowerUnit === 's') {
    const ms = lowerUnit === 's' ? absNum * 1000 : absNum;
    const token = nearestToken(ms, DURATION_MS_TO_TOKEN);
    if(!token) return null;
    return negative ? `calc(${token} * -1)` : token;
  }

  // Relative em
  if(lowerUnit === 'em') {
    if(prop === 'letter-spacing') {
      return nearestToken(n, TRACKING_EM_TO_TOKEN);
    }
    const token = nearestToken(absNum, EM_TO_TOKEN);
    if(!token) return null;
    return negative ? `calc(${token} * -1)` : token;
  }

  // Lengths (px / rem)
  const absPx = lowerUnit === 'rem' ? absNum * 16 : absNum;
  let token = null;

  if(prop === 'font-size' || prop === 'font' || /^--(?:type-.*-size|.*(?:font-size|text-size))$/.test(prop)) {
    if(isHtmlBlock && Math.abs(absPx - 16) < 0.01 && !negative) {
      return 'var(--ds-root-font-size)';
    }
    if(negative) return null;
    token = absPx < 9 || absPx > 48 ? mapSpaceOrSize(absPx) : nearestToken(absPx, TEXT_PX_TO_TOKEN);
  } else if(prop === 'line-height' || /^--.*(?:line-height|leading)$/.test(prop)) {
    if(negative) return null;
    token = absPx < 12 || absPx > 32 ? mapSpaceOrSize(absPx) : nearestToken(absPx, LEADING_PX_TO_TOKEN);
  } else if(RADIUS_PROP_RE.test(prop)) {
    if(negative) return null;
    if(absPx >= 36) {
      token = 'var(--ds-radius-pill)';
    } else if(absPx < 1.5) {
      token = 'var(--ds-space-px)';
    } else {
      token = nearestToken(absPx, RADIUS_PX_TO_TOKEN);
    }
  } else if(BORDER_WIDTH_PROP_RE.test(prop)) {
    if(!negative && absPx <= 5) {
      token = nearestToken(absPx, BORDER_WIDTH_PX_TO_TOKEN);
    } else {
      token = mapSpaceOrSize(absPx);
    }
  } else {
    token = mapSpaceOrSize(absPx);
  }

  if(!token) return null;
  return negative ? `calc(${token} * -1)` : token;
}

function maskProtectedSpans(value) {
  const tokens = [];
  const mask = (str) => {
    const id = `__DS_MASK_${tokens.length}__`;
    tokens.push(str);
    return id;
  };
  let out = '';
  let i = 0;
  while(i < value.length) {
    // Block comment inside declaration value
    if(value[i] === '/' && value[i + 1] === '*') {
      const end = value.indexOf('*/', i + 2);
      const slice = end === -1 ? value.slice(i) : value.slice(i, end + 2);
      out += mask(slice);
      i += slice.length;
      continue;
    }
    // Line comment inside multi-line declaration value
    if(value[i] === '/' && value[i + 1] === '/') {
      const end = value.indexOf('\n', i + 2);
      const slice = end === -1 ? value.slice(i) : value.slice(i, end);
      out += mask(slice);
      i += slice.length;
      continue;
    }
    // url(...), path(...), or polygon(...)
    if(/^(?:url|path|polygon)\(/i.test(value.slice(i))) {
      const openIdx = value.indexOf('(', i);
      let depth = 1;
      let j = openIdx + 1;
      let quote = null;
      while(j < value.length && depth > 0) {
        const ch = value[j];
        if(quote) {
          if(ch === '\\') { j += 2; continue; }
          if(ch === quote) quote = null;
        } else {
          if(ch === '\'' || ch === '"') quote = ch;
          else if(ch === '(') depth++;
          else if(ch === ')') depth--;
        }
        j++;
      }
      out += mask(value.slice(i, j));
      i = j;
      continue;
    }
    // Quoted strings ('...' or "...")
    if(value[i] === '\'' || value[i] === '"') {
      const quote = value[i];
      let j = i + 1;
      while(j < value.length) {
        if(value[j] === '\\') { j += 2; continue; }
        if(value[j] === quote) { j++; break; }
        j++;
      }
      out += mask(value.slice(i, j));
      i = j;
      continue;
    }
    out += value[i++];
  }
  return {masked: out, restore: (s) => s.replace(/__DS_MASK_(\d+)__/g, (_, idx) => tokens[Number(idx)])};
}

function transformDeclarationValue(prop, rawValue, {fix = false, isHtmlBlock = false} = {}) {
  const lowerProp = prop.toLowerCase();
  if(SKIP_PROPS.has(lowerProp)) {
    return {nextValue: rawValue, hadViolation: false, replacements: 0};
  }
  // Never touch Sass compile-time variables or interpolation
  if(rawValue.includes('$') || rawValue.includes('#{')) {
    return {nextValue: rawValue, hadViolation: false, replacements: 0};
  }

  const {masked, restore} = maskProtectedSpans(rawValue);
  let hadViolation = false;
  let replacements = 0;

  // 1. Check semantic border shorthands first
  if(BORDER_SHORTHAND_PROP_RE.test(lowerProp)) {
    const trimmed = masked.trim();
    const importantMatch = trimmed.match(/\s*!important\s*$/i);
    const core = importantMatch ? trimmed.slice(0, trimmed.length - importantMatch[0].length).trim() : trimmed;
    const normalized = core.replace(/\s+/g, ' ');
    for(const {re, token} of SEMANTIC_BORDER_SHORTHANDS) {
      if(re.test(normalized)) {
        hadViolation = true;
        replacements++;
        if(!fix) return {nextValue: rawValue, hadViolation: true, replacements: 0};
        const leadWs = masked.match(/^\s*/)[0];
        const trailWs = masked.match(/\s*$/)[0];
        const suffix = importantMatch ? ' !important' : '';
        return {nextValue: restore(`${leadWs}${token}${suffix}${trailWs}`), hadViolation: true, replacements};
      }
    }
  }

  // 2. Replace blur(<num><px|rem>) calls with --ds-blur-* tokens
  let working = masked.replace(BLUR_CALL_RE, (full, numStr, unit) => {
    const n = Number(numStr);
    if(!Number.isFinite(n) || n === 0) return full;
    hadViolation = true;
    if(!fix) return full;
    const absPx = unit.toLowerCase() === 'rem' ? Math.abs(n) * 16 : Math.abs(n);
    const token = nearestToken(absPx, BLUR_PX_TO_TOKEN);
    if(!token) return full;
    replacements++;
    return `blur(${token})`;
  });

  // 3. Replace all remaining non-zero px/rem/em/ms/s literals
  working = working.replace(LITERAL_RE, (lit, numStr, unit) => {
    const n = Number(numStr);
    if(!Number.isFinite(n) || n === 0) return lit;
    hadViolation = true;
    if(!fix) return lit;
    const mapped = mapLiteralToToken(lowerProp, numStr, unit, {isHtmlBlock});
    if(!mapped) return lit;
    replacements++;
    return mapped;
  });

  // 4. Replace raw color literals (#hex, rgb/rgba, hsl/hsla, white/black)
  const colorRes = transformColorDeclarationValue(lowerProp, working, {fix});
  if(colorRes.hadViolation) {
    hadViolation = true;
    replacements += colorRes.replacements;
    working = colorRes.nextValue;
  }

  // 5. Replace non-0% / non-100% / non--100% percentage literals
  const pctRes = transformPercentageDeclarationValue(lowerProp, working, {fix});
  if(pctRes.hadViolation) {
    hadViolation = true;
    replacements += pctRes.replacements;
    working = pctRes.nextValue;
  }

  // 6. Replace raw font-weight numbers/keywords with --ds-weight-* tokens
  const weightRes = transformFontWeightDeclarationValue(lowerProp, working, {fix});
  if(weightRes.hadViolation) {
    hadViolation = true;
    replacements += weightRes.replacements;
    working = weightRes.nextValue;
  }

  // 7. Replace unitless line-height and fractional opacity literals with --ds-* tokens
  const lhOpRes = transformLineHeightAndOpacityDeclarationValue(lowerProp, working, {fix});
  if(lhOpRes.hadViolation) {
    hadViolation = true;
    replacements += lhOpRes.replacements;
    working = lhOpRes.nextValue;
  }

  return {
    nextValue: fix ? restore(working) : rawValue,
    hadViolation,
    replacements
  };
}

function processDeclarationText(declText, {fix = false, blockStack = []} = {}) {
  const trimmedStart = declText.trimStart();
  if(!trimmedStart || trimmedStart.startsWith('@') || trimmedStart.startsWith('$')) {
    return {nextText: declText, violation: null, replacements: 0};
  }
  // Skip declarations inside @font-face or @property (CSS spec forbids var() in @property initial-value)
  if(blockStack.some((h) => /^@(?:font-face|property)\b/i.test(h))) {
    return {nextText: declText, violation: null, replacements: 0};
  }

  const colonIdx = declText.indexOf(':');
  if(colonIdx === -1) {
    return {nextText: declText, violation: null, replacements: 0};
  }

  const propPart = declText.slice(0, colonIdx);
  const prop = propPart.trim();
  if(!/^(?:--[a-zA-Z0-9_-]+|[a-zA-Z-][a-zA-Z0-9_-]*)$/.test(prop)) {
    return {nextText: declText, violation: null, replacements: 0};
  }

  const valuePart = declText.slice(colonIdx + 1);
  const topBlock = blockStack.length ? blockStack[blockStack.length - 1] : '';
  const isHtmlBlock = /^html$/i.test(topBlock);

  const {nextValue, hadViolation, replacements} = transformDeclarationValue(prop, valuePart, {fix, isHtmlBlock});
  if(!hadViolation) {
    return {nextText: declText, violation: null, replacements: 0};
  }
  return {
    nextText: fix ? `${propPart}:${nextValue}` : declText,
    violation: `${prop}: ${valuePart.trim().replace(/\s+/g, ' ')}`,
    replacements
  };
}

export function processCssSegment(css, {fix = false} = {}) {
  const violations = [];
  let replacedLiterals = 0;
  let usedResponsiveBreakpoint = false;
  const blockStack = [];
  let out = '';
  let i = 0;
  const len = css.length;

  while(i < len) {
    const ch = css[i];

    // Whitespace
    if(ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      out += ch;
      i++;
      continue;
    }

    // Block comment
    if(ch === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      const slice = end === -1 ? css.slice(i) : css.slice(i, end + 2);
      out += slice;
      i += slice.length;
      continue;
    }

    // Line comment
    if(ch === '/' && css[i + 1] === '/') {
      const end = css.indexOf('\n', i + 2);
      const slice = end === -1 ? css.slice(i) : css.slice(i, end);
      out += slice;
      i += slice.length;
      continue;
    }

    // Closing brace
    if(ch === '}') {
      blockStack.pop();
      out += ch;
      i++;
      continue;
    }

    // Statement: scan until top-level `;`, `{`, or `}`
    const start = i;
    let parenDepth = 0;
    let quote = null;
    while(i < len) {
      const c = css[i];
      if(quote) {
        if(c === '\\') { i += 2; continue; }
        if(c === quote) quote = null;
        i++;
        continue;
      }
      // Handle Sass interpolation #{...}
      if(c === '#' && css[i + 1] === '{') {
        let interpDepth = 1;
        i += 2;
        while(i < len && interpDepth > 0) {
          if(css[i] === '{') interpDepth++;
          else if(css[i] === '}') interpDepth--;
          i++;
        }
        continue;
      }
      if(c === '/' && css[i + 1] === '*') {
        const end = css.indexOf('*/', i + 2);
        i = end === -1 ? len : end + 2;
        continue;
      }
      if(c === '/' && css[i + 1] === '/') {
        const end = css.indexOf('\n', i + 2);
        i = end === -1 ? len : end;
        continue;
      }
      if(c === '\'' || c === '"') {
        quote = c;
        i++;
        continue;
      }
      if(c === '(') { parenDepth++; i++; continue; }
      if(c === ')') { if(parenDepth > 0) parenDepth--; i++; continue; }
      if(parenDepth === 0 && (c === ';' || c === '{' || c === '}')) {
        break;
      }
      i++;
    }

    const segment = css.slice(start, i);
    const term = i < len ? css[i] : '';

    if(term === '{') {
      // Selector or at-rule header — validate/fix responsive @media/@container px breakpoints
      const cleanedHeader = segment.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').trim();
      blockStack.push(cleanedHeader);
      const bpRes = transformResponsiveAtRuleHeader(segment, {fix});
      if(bpRes.hadViolation && !fix) {
        violations.push(cleanedHeader.replace(/\s+/g, ' '));
      }
      if(bpRes.usedBreakpointVar) {
        usedResponsiveBreakpoint = true;
      }
      replacedLiterals += bpRes.replacements;
      out += bpRes.nextHeader + '{';
      i++;
    } else if(term === ';') {
      const {nextText, violation, replacements} = processDeclarationText(segment, {fix, blockStack});
      if(violation && !fix) violations.push(violation);
      replacedLiterals += replacements;
      out += nextText + ';';
      i++;
    } else if(term === '}') {
      // Semicolon-less declaration right before `}`
      const {nextText, violation, replacements} = processDeclarationText(segment, {fix, blockStack});
      if(violation && !fix) violations.push(violation);
      replacedLiterals += replacements;
      out += nextText;
      // Leave `}` to be handled by the closing-brace branch next iteration
    } else {
      out += segment;
    }
  }

  const finalCss = fix && usedResponsiveBreakpoint ? ensureResponsiveBreakpointImport(out) : out;
  return {nextCss: fix ? finalCss : css, violations, replacedLiterals, usedResponsiveBreakpoint};
}

export function processVueInlineStyles(template, {fix = false} = {}) {
  const violations = [];
  let replacedLiterals = 0;

  const nextTemplate = template.replace(/(?<![:\w-])(style=)(["'])([^"']+)\2/g, (full, attr, quote, styleContent) => {
    const parts = styleContent.split(';');
    let anyChanged = false;
    const nextParts = parts.map((part) => {
      if(!part.trim()) return part;
      const {nextText, violation, replacements} = processDeclarationText(part, {fix, blockStack: []});
      if(violation) {
        if(!fix) violations.push(`style="${violation}"`);
        anyChanged = true;
        replacedLiterals += replacements;
      }
      return fix ? nextText : part;
    });
    if(!fix || !anyChanged) return full;
    return `${attr}${quote}${nextParts.join(';')}${quote}`;
  });

  return {nextTemplate: fix ? nextTemplate : template, violations, replacedLiterals};
}

function isExcluded(relPath, excludeList) {
  const norm = relPath.split(path.sep).join('/');
  if(SKIP_FILES.has(norm)) return true;
  for(const ex of excludeList) {
    if(ex.endsWith('/')) {
      if(norm.startsWith(ex)) return true;
    } else if(norm === ex) {
      return true;
    }
  }
  return false;
}

function walkStyleFiles(dir, rootDir, excludeList, out = []) {
  for(const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if(entry.isDirectory()) {
      if(SKIP_DIRS.has(entry.name)) continue;
      walkStyleFiles(full, rootDir, excludeList, out);
    } else if(/\.(?:scss|css|vue)$/.test(entry.name)) {
      const rel = path.relative(rootDir, full);
      if(!isExcluded(rel, excludeList)) out.push(full);
    }
  }
  return out;
}

export function auditDesignTokens({
  rootDir = ROOT,
  fix = false,
  scopeDirs = ['src/vue', 'src/components', 'src/ugram'],
  excludeFiles = []
} = {}) {
  const seen = new Set();
  const files = [];
  for(const relDir of scopeDirs) {
    const absDir = path.join(rootDir, relDir);
    if(fs.existsSync(absDir)) {
      for(const f of walkStyleFiles(absDir, rootDir, excludeFiles)) {
        if(!seen.has(f)) {
          seen.add(f);
          files.push(f);
        }
      }
    }
  }

  let totalViolations = 0;
  let fixedFiles = 0;
  let replacedLiterals = 0;
  const perFile = [];

  for(const filePath of files) {
    const original = fs.readFileSync(filePath, 'utf8');
    const rel = path.relative(rootDir, filePath).split(path.sep).join('/');

    if(filePath.endsWith('.vue')) {
      let updated = original;
      const fileViolations = [];

      // 1. Audit / fix <style> blocks
      updated = updated.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (m, open, body, close) => {
        const {nextCss, violations, replacedLiterals: reps, usedResponsiveBreakpoint} = processCssSegment(body, {fix});
        fileViolations.push(...violations);
        replacedLiterals += reps;
        if(!fix) return m;
        let nextOpen = open;
        if(usedResponsiveBreakpoint && !/\blang\s*=\s*["']scss["']/i.test(open)) {
          nextOpen = open.replace(/>$/, ' lang="scss">');
        }
        return `${nextOpen}${nextCss}${close}`;
      });

      // 2. Audit / fix static inline style="..." attributes in <template>
      updated = updated.replace(/(<template[^>]*>)([\s\S]*?)(<\/template>)/g, (m, open, body, close) => {
        const {nextTemplate, violations, replacedLiterals: reps} = processVueInlineStyles(body, {fix});
        fileViolations.push(...violations);
        replacedLiterals += reps;
        return fix ? `${open}${nextTemplate}${close}` : m;
      });

      if(fix && updated !== original) {
        fs.writeFileSync(filePath, updated, 'utf8');
        fixedFiles++;
      } else if(!fix && fileViolations.length) {
        totalViolations += fileViolations.length;
        perFile.push({file: rel, count: fileViolations.length, samples: fileViolations.slice(0, 6)});
      }
    } else {
      const {nextCss, violations, replacedLiterals: reps} = processCssSegment(original, {fix});
      replacedLiterals += reps;
      if(fix && nextCss !== original) {
        fs.writeFileSync(filePath, nextCss, 'utf8');
        fixedFiles++;
      } else if(!fix && violations.length) {
        totalViolations += violations.length;
        perFile.push({file: rel, count: violations.length, samples: violations.slice(0, 6)});
      }
    }
  }

  return {
    scannedFiles: files.length,
    fixedFiles,
    replacedLiterals,
    totalViolations,
    filesWithViolations: perFile.length,
    perFile: perFile.slice(0, 50)
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if(isMain) {
  const fix = process.argv.includes('--fix');
  const includeAllScss = process.argv.includes('--all-scss');
  const excludeArg = process.argv.find((arg) => arg.startsWith('--exclude='));
  const excludeFiles = excludeArg
    ? excludeArg.slice('--exclude='.length).split(',').map((s) => s.trim()).filter(Boolean)
    : [];
  const scopeDirs = includeAllScss
    ? ['src']
    : ['src/vue', 'src/components', 'src/ugram'];
  const report = auditDesignTokens({fix, scopeDirs, excludeFiles});
  console.log(JSON.stringify(report, null, 2));
  process.exit(!fix && report.totalViolations > 0 ? 1 : 0);
}
