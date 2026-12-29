/**
 * Canonical proportional percentage-token and responsive-breakpoint
 * validators + deterministic codemod helpers imported by
 * `scripts/check-design-tokens.mjs`.
 *
 * Every `--ds-pct-*` token emitted here MUST be defined in
 * `src/scss/components/_percentageTokens.scss` (imported via `_tokens.scss`),
 * and `--ds-radius-round` MUST be defined in `src/scss/components/_tokens.scss`.
 * Every `bp.$*` breakpoint variable MUST be published by
 * `src/config/responsive.js` (`responsive-breakpoints`).
 */

import {getResponsiveBreakpointVarName, RESPONSIVE_BREAKPOINTS} from '../src/config/responsive.js';

export const RADIUS_PROP_RE = /border(?:-[a-z-]+)?-radius$|^--.*radius/i;
const PCT_LITERAL_RE = /(?<![a-zA-Z0-9_.-])(-?(?:\d+\.?\d*|\.\d+))%/g;
const RESPONSIVE_HEADER_RE = /^@(media|container)\b/i;
const RESPONSIVE_PX_RE = /(?<![a-zA-Z0-9_.-])(\d+(?:\.\d+)?)px\b/gi;

export const BREAKPOINT_PX_TO_SCSS_VAR = new Map(
  Object.entries(RESPONSIVE_BREAKPOINTS).map(([key, px]) => [px, `bp.${getResponsiveBreakpointVarName(key)}`])
);

const PCT_TO_TOKEN = new Map([
  [0.01, 'var(--ds-pct-0-01)'],
  [1, 'var(--ds-pct-1)'],
  [1.61, 'var(--ds-pct-1-61)'],
  [1.72, 'var(--ds-pct-1-72)'],
  [2.56, 'var(--ds-pct-2-56)'],
  [3, 'var(--ds-pct-3)'],
  [4, 'var(--ds-pct-4)'],
  [4.85, 'var(--ds-pct-4-85)'],
  [5, 'var(--ds-pct-5)'],
  [5.8, 'var(--ds-pct-5-8)'],
  [6, 'var(--ds-pct-6)'],
  [7.21, 'var(--ds-pct-7-21)'],
  [8, 'var(--ds-pct-8)'],
  [8.4, 'var(--ds-pct-8-4)'],
  [8.6, 'var(--ds-pct-8-6)'],
  [8.98, 'var(--ds-pct-8-98)'],
  [10, 'var(--ds-pct-10)'],
  [10.86, 'var(--ds-pct-10-86)'],
  [11, 'var(--ds-pct-11)'],
  [12, 'var(--ds-pct-12)'],
  [12.94, 'var(--ds-pct-12-94)'],
  [14, 'var(--ds-pct-14)'],
  [14.73, 'var(--ds-pct-14-73)'],
  [15, 'var(--ds-pct-15)'],
  [20, 'var(--ds-pct-20)'],
  [20.35, 'var(--ds-pct-20-35)'],
  [22, 'var(--ds-pct-22)'],
  [23.88, 'var(--ds-pct-23-88)'],
  [24, 'var(--ds-pct-24)'],
  [25, 'var(--ds-pct-25)'],
  [27, 'var(--ds-pct-27)'],
  [28.3, 'var(--ds-pct-28-3)'],
  [28.5, 'var(--ds-pct-28-5)'],
  [30, 'var(--ds-pct-30)'],
  [33, 'var(--ds-pct-33)'],
  [33.333333, 'var(--ds-pct-33-33)'],
  [33.4, 'var(--ds-pct-33-4)'],
  [35, 'var(--ds-pct-35)'],
  [40, 'var(--ds-pct-40)'],
  [41.3, 'var(--ds-pct-41-3)'],
  [45, 'var(--ds-pct-45)'],
  [47, 'var(--ds-pct-47)'],
  [48, 'var(--ds-pct-48)'],
  [48.54, 'var(--ds-pct-48-54)'],
  [49, 'var(--ds-pct-49)'],
  [50, 'var(--ds-pct-50)'],
  [51.27, 'var(--ds-pct-51-27)'],
  [51.72, 'var(--ds-pct-51-72)'],
  [52, 'var(--ds-pct-52)'],
  [55, 'var(--ds-pct-55)'],
  [55.62, 'var(--ds-pct-55-62)'],
  [56, 'var(--ds-pct-56)'],
  [56.25, 'var(--ds-pct-56-25)'],
  [56.5, 'var(--ds-pct-56-5)'],
  [57.5, 'var(--ds-pct-57-5)'],
  [60, 'var(--ds-pct-60)'],
  [62, 'var(--ds-pct-62)'],
  [65, 'var(--ds-pct-65)'],
  [66, 'var(--ds-pct-66)'],
  [66.6, 'var(--ds-pct-66-6)'],
  [68, 'var(--ds-pct-68)'],
  [70, 'var(--ds-pct-70)'],
  [71, 'var(--ds-pct-71)'],
  [72, 'var(--ds-pct-72)'],
  [73, 'var(--ds-pct-73)'],
  [75, 'var(--ds-pct-75)'],
  [78, 'var(--ds-pct-78)'],
  [78.571428, 'var(--ds-pct-78-57)'],
  [79.42, 'var(--ds-pct-79-42)'],
  [80, 'var(--ds-pct-80)'],
  [82, 'var(--ds-pct-82)'],
  [85, 'var(--ds-pct-85)'],
  [85.27, 'var(--ds-pct-85-27)'],
  [86, 'var(--ds-pct-86)'],
  [86.29, 'var(--ds-pct-86-29)'],
  [86.46, 'var(--ds-pct-86-46)'],
  [87.5, 'var(--ds-pct-87-5)'],
  [88, 'var(--ds-pct-88)'],
  [90, 'var(--ds-pct-90)'],
  [91.4, 'var(--ds-pct-91-4)'],
  [92, 'var(--ds-pct-92)'],
  [93, 'var(--ds-pct-93)'],
  [94, 'var(--ds-pct-94)'],
  [94.83, 'var(--ds-pct-94-83)'],
  [95, 'var(--ds-pct-95)'],
  [97.44, 'var(--ds-pct-97-44)'],
  [100.03, 'var(--ds-pct-100-03)'],
  [107.39, 'var(--ds-pct-107-39)'],
  [110, 'var(--ds-pct-110)'],
  [110.7, 'var(--ds-pct-110-7)'],
  [111, 'var(--ds-pct-111)'],
  [112.5, 'var(--ds-pct-112-5)'],
  [114.57, 'var(--ds-pct-114-57)'],
  [115, 'var(--ds-pct-115)'],
  [117.26, 'var(--ds-pct-117-26)'],
  [125, 'var(--ds-pct-125)'],
  [130, 'var(--ds-pct-130)'],
  [134, 'var(--ds-pct-134)'],
  [136.36363636, 'var(--ds-pct-136-36)'],
  [150, 'var(--ds-pct-150)'],
  [200, 'var(--ds-pct-200)'],
  [237, 'var(--ds-pct-237)'],
  [241.52, 'var(--ds-pct-241-52)'],
  [300, 'var(--ds-pct-300)']
]);

function nearestPctToken(absValue) {
  if(PCT_TO_TOKEN.has(absValue)) return PCT_TO_TOKEN.get(absValue);
  let bestKey = null;
  let bestDiff = Infinity;
  for(const key of PCT_TO_TOKEN.keys()) {
    const diff = Math.abs(key - absValue);
    if(diff < bestDiff) {
      bestDiff = diff;
      bestKey = key;
    }
  }
  return bestKey !== null ? PCT_TO_TOKEN.get(bestKey) : null;
}

export function transformPercentageDeclarationValue(lowerProp, maskedValue, {fix = false} = {}) {
  let hadViolation = false;
  let replacements = 0;

  const working = maskedValue.replace(PCT_LITERAL_RE, (full, numStr) => {
    const n = Number(numStr);
    if(!Number.isFinite(n) || n === 0 || n === 100 || n === -100) {
      return full;
    }
    hadViolation = true;
    if(!fix) return full;

    if(n === 50 && RADIUS_PROP_RE.test(lowerProp)) {
      replacements++;
      return 'var(--ds-radius-round)';
    }
    if(n === -50) {
      replacements++;
      return 'var(--ds-pct-neg-50)';
    }
    const token = nearestPctToken(Math.abs(n));
    if(!token) return full;
    replacements++;
    return n < 0 ? `calc(${token} * -1)` : token;
  });

  return {
    nextValue: fix ? working : maskedValue,
    hadViolation,
    replacements
  };
}

function maskAtRuleSpans(header) {
  const tokens = [];
  const mask = (str) => {
    const id = `__DS_AT_MASK_${tokens.length}__`;
    tokens.push(str);
    return id;
  };
  let out = '';
  let i = 0;
  while(i < header.length) {
    if(header[i] === '/' && header[i + 1] === '*') {
      const end = header.indexOf('*/', i + 2);
      const slice = end === -1 ? header.slice(i) : header.slice(i, end + 2);
      out += mask(slice);
      i += slice.length;
      continue;
    }
    if(header[i] === '/' && header[i + 1] === '/') {
      const end = header.indexOf('\n', i + 2);
      const slice = end === -1 ? header.slice(i) : header.slice(i, end);
      out += mask(slice);
      i += slice.length;
      continue;
    }
    if(header[i] === '#' && header[i + 1] === '{') {
      let depth = 1;
      let j = i + 2;
      while(j < header.length && depth > 0) {
        if(header[j] === '{') depth++;
        else if(header[j] === '}') depth--;
        j++;
      }
      out += mask(header.slice(i, j));
      i = j;
      continue;
    }
    if(header[i] === '\'' || header[i] === '"') {
      const quote = header[i];
      let j = i + 1;
      while(j < header.length) {
        if(header[j] === '\\') { j += 2; continue; }
        if(header[j] === quote) { j++; break; }
        j++;
      }
      out += mask(header.slice(i, j));
      i = j;
      continue;
    }
    out += header[i++];
  }
  return {masked: out, restore: (s) => s.replace(/__DS_AT_MASK_(\d+)__/g, (_, idx) => tokens[Number(idx)])};
}

export function transformResponsiveAtRuleHeader(header, {fix = false} = {}) {
  const cleaned = header
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .trim();
  const match = cleaned.match(RESPONSIVE_HEADER_RE);
  if(!match) {
    return {nextHeader: header, hadViolation: false, replacements: 0, usedBreakpointVar: false};
  }
  const isContainer = match[1].toLowerCase() === 'container';
  const {masked, restore} = maskAtRuleSpans(header);
  let hadViolation = false;
  let replacements = 0;
  let usedBreakpointVar = false;

  const working = masked.replace(RESPONSIVE_PX_RE, (full, numStr) => {
    const n = Number(numStr);
    if(!Number.isFinite(n) || n === 0) return full;
    hadViolation = true;
    if(!fix) return full;
    const scssVar = BREAKPOINT_PX_TO_SCSS_VAR.get(n);
    if(!scssVar) return full;
    replacements++;
    usedBreakpointVar = true;
    return isContainer ? `#{${scssVar}}` : scssVar;
  });

  return {
    nextHeader: fix ? restore(working) : header,
    hadViolation,
    replacements,
    usedBreakpointVar
  };
}

export function ensureResponsiveBreakpointImport(css) {
  if(/@use\s+['"]responsive-breakpoints['"]\s+as\s+bp\s*;/.test(css)) {
    return css;
  }
  const useStmt = "@use 'responsive-breakpoints' as bp;";
  // If CSS starts with a newline (typical inside Vue <style> blocks), preserve it
  const leadingNewline = css.match(/^\r?\n/);
  if(leadingNewline) {
    return `${leadingNewline[0]}${useStmt}\n${css.slice(leadingNewline[0].length)}`;
  }
  return `${useStmt}\n${css}`;
}
