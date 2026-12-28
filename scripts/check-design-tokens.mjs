/**
 * Design-system token validator & deterministic codemod (`--fix`) for Ugram.
 * Ensures CSS/SCSS/Vue `<style>` files use canonical `--ds-*` / `--type-*` / theme tokens
 * instead of raw `px`/`rem`/`em` literals for typography, spacing, and radii.
 *
 * Usage:
 *   node scripts/check-design-tokens.mjs          # strict check (exits 1 if violations > 0)
 *   node scripts/check-design-tokens.mjs --fix    # deterministically replace raw literals with --ds-* tokens
 */

import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['vendor', 'tests', 'node_modules', 'scripts']);
const SKIP_FILES = new Set([
  'src/scss/components/_tokens.scss',
  'src/scss/components/_typography.scss',
  'src/scss/_variables.scss',
  'src/scss/_shared.scss',
  'src/scss/_mixins.scss',
  'src/scss/partials/_chatVariables.scss',
  'src/scss/base.scss'
]);

// Canonical spacing scale in px (16px root) -> --ds-space-* token
const SPACE_PX_TO_TOKEN = new Map([
  [1, 'var(--ds-space-px)'],
  [2, 'var(--ds-space-0-5)'],
  [4, 'var(--ds-space-1)'],
  [6, 'var(--ds-space-1-5)'],
  [8, 'var(--ds-space-2)'],
  [10, 'var(--ds-space-2-5)'],
  [12, 'var(--ds-space-3)'],
  [14, 'var(--ds-space-3-5)'],
  [16, 'var(--ds-space-4)'],
  [18, 'var(--ds-space-4-5)'],
  [20, 'var(--ds-space-5)'],
  [24, 'var(--ds-space-6)'],
  [28, 'var(--ds-space-7)'],
  [32, 'var(--ds-space-8)'],
  [40, 'var(--ds-space-10)'],
  [48, 'var(--ds-space-12)'],
  [56, 'var(--ds-space-14)'],
  [64, 'var(--ds-space-16)']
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
  [24, 'var(--ds-radius-3xl)']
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
  [32, 'var(--ds-text-5xl)']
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
  [28, 'var(--ds-leading-display)']
]);

const CHECKED_PROP_RE = /(?<![-$a-zA-Z0-9_])(font-size|line-height|border-radius|gap|row-gap|column-gap|padding(?:-[a-z-]+)?|margin(?:-[a-z-]+)?)\s*:\s*([^;{}]+);/gi;
const LITERAL_RE = /(-?(?:\d+\.?\d*|\.\d+))(px|rem|em)\b/gi;

function toPx(numStr, unit) {
  const n = Number(numStr);
  if(!Number.isFinite(n)) return null;
  if(unit === 'px') return n;
  if(unit === 'rem') return n * 16;
  return null;
}

function nearestToken(pxAbs, map) {
  if(map.has(pxAbs)) return map.get(pxAbs);
  let bestKey = null;
  let bestDiff = Infinity;
  for(const key of map.keys()) {
    const diff = Math.abs(key - pxAbs);
    if(diff < bestDiff) {
      bestDiff = diff;
      bestKey = key;
    }
  }
  return bestKey !== null ? map.get(bestKey) : null;
}

function mapLiteralToToken(prop, rawNum, unit) {
  const n = Number(rawNum);
  if(!Number.isFinite(n) || n === 0) return null;
  const px = toPx(rawNum, unit);
  if(px === null) return null; // preserve em (font-relative) only if intentionally em, or convert below
  const negative = px < 0;
  const absPx = Math.abs(px);

  let token;
  if(prop === 'font-size') {
    if(negative) return null;
    token = nearestToken(absPx, TEXT_PX_TO_TOKEN);
  } else if(prop === 'line-height') {
    if(negative) return null;
    token = nearestToken(absPx, LEADING_PX_TO_TOKEN);
  } else if(prop === 'border-radius') {
    if(negative) return null;
    token = absPx >= 36 ? 'var(--ds-radius-pill)' : nearestToken(absPx, RADIUS_PX_TO_TOKEN);
  } else {
    token = nearestToken(absPx, SPACE_PX_TO_TOKEN);
  }

  if(!token) return null;
  return negative ? `calc(${token} * -1)` : token;
}

function walkStyleFiles(dir, out = []) {
  for(const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if(entry.isDirectory()) {
      if(SKIP_DIRS.has(entry.name)) continue;
      walkStyleFiles(full, out);
    } else if(/\.(?:scss|css|vue)$/.test(entry.name)) {
      const rel = path.relative(ROOT, full);
      if(!SKIP_FILES.has(rel)) out.push(full);
    }
  }
  return out;
}

function processCssSegment(css, {fix = false} = {}) {
  const violations = [];
  const nextCss = css.replace(CHECKED_PROP_RE, (fullMatch, rawProp, rawValue) => {
    const prop = rawProp.toLowerCase();
    // Skip lines that are SCSS variable assignments or inside calc/var fallbacks with SCSS interpolation
    if(rawValue.includes('#{') || rawValue.includes('$')) {
      return fullMatch;
    }

    let replacedValue = rawValue;
    let hadViolation = false;

    replacedValue = rawValue.replace(LITERAL_RE, (lit, numStr, unit) => {
      const lowerUnit = unit.toLowerCase();
      const num = Number(numStr);
      if(num === 0) return lit;
      if(lowerUnit === 'em') {
        // Only flag em on font-size/padding/margin/gap/border-radius when numeric
        hadViolation = true;
        if(!fix) return lit;
        const mapped = mapLiteralToToken(prop, String(num * 16), 'px');
        return mapped || lit;
      }
      hadViolation = true;
      if(!fix) return lit;
      const mapped = mapLiteralToToken(prop, numStr, lowerUnit);
      return mapped || lit;
    });

    if(hadViolation && !fix) {
      violations.push(`${prop}: ${rawValue.trim()}`);
    }
    return fix ? `${rawProp}: ${replacedValue};` : fullMatch;
  });

  return {nextCss, violations};
}

export function auditDesignTokens({rootDir = ROOT, fix = false, scopeDirs = ['src/vue', 'src/components', 'src/ugram/scss']} = {}) {
  const files = [];
  for(const relDir of scopeDirs) {
    const absDir = path.join(rootDir, relDir);
    if(fs.existsSync(absDir)) walkStyleFiles(absDir, files);
  }

  let totalViolations = 0;
  let fixedFiles = 0;
  const perFile = [];

  for(const filePath of files) {
    const original = fs.readFileSync(filePath, 'utf8');
    const rel = path.relative(rootDir, filePath);

    if(filePath.endsWith('.vue')) {
      let changed = false;
      const fileViolations = [];
      const updated = original.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (m, open, body, close) => {
        // Strip comments only when checking, preserve when fixing by scanning line-by-line
        if(!fix) {
          const stripped = body.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
          const {violations} = processCssSegment(stripped, {fix: false});
          fileViolations.push(...violations);
          return m;
        }
        const lines = body.split('\n').map((line) => {
          if(/^\s*\/\//.test(line) || line.includes('/*')) return line;
          const {nextCss} = processCssSegment(line, {fix: true});
          return nextCss;
        });
        const nextBody = lines.join('\n');
        if(nextBody !== body) changed = true;
        return `${open}${nextBody}${close}`;
      });
      if(fix && changed) {
        fs.writeFileSync(filePath, updated, 'utf8');
        fixedFiles++;
      } else if(fileViolations.length) {
        totalViolations += fileViolations.length;
        perFile.push({file: rel, count: fileViolations.length, samples: fileViolations.slice(0, 4)});
      }
    } else {
      if(!fix) {
        const stripped = original.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
        const {violations} = processCssSegment(stripped, {fix: false});
        if(violations.length) {
          totalViolations += violations.length;
          perFile.push({file: rel, count: violations.length, samples: violations.slice(0, 4)});
        }
      } else {
        let inBlockComment = false;
        const lines = original.split('\n').map((line) => {
          if(inBlockComment) {
            if(line.includes('*/')) inBlockComment = false;
            return line;
          }
          if(line.includes('/*')) {
            if(!line.includes('*/')) inBlockComment = true;
            return line;
          }
          if(/^\s*\/\//.test(line)) return line;
          const {nextCss} = processCssSegment(line, {fix: true});
          return nextCss;
        });
        const updated = lines.join('\n');
        if(updated !== original) {
          fs.writeFileSync(filePath, updated, 'utf8');
          fixedFiles++;
        }
      }
    }
  }

  return {
    scannedFiles: files.length,
    fixedFiles,
    totalViolations,
    filesWithViolations: perFile.length,
    perFile: perFile.slice(0, 30)
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if(isMain) {
  const fix = process.argv.includes('--fix');
  const includeAllScss = process.argv.includes('--all-scss');
  const scopeDirs = includeAllScss
    ? ['src/vue', 'src/components', 'src/ugram/scss', 'src/scss/partials']
    : ['src/vue', 'src/components', 'src/ugram/scss'];
  const report = auditDesignTokens({fix, scopeDirs});
  console.log(JSON.stringify(report, null, 2));
  process.exit(!fix && report.totalViolations > 0 ? 1 : 0);
}
