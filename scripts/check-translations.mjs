/**
 * Audits every static translation key referenced across `src/` against `src/lang.js` and `src/langSign.js`.
 * Exits non-zero if any referenced key is missing from local fallback packs.
 *
 * Usage:
 *   node scripts/check-translations.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = path.join(ROOT, 'src');

// Patterns that reference i18n keys in Vue templates, JS controllers, and config models.
const KEY_PATTERNS = [
  /\b(?:i18n|i18nAdapter\.t|I18n\.format|_i18n|t)\(\s*['"]([A-Z][A-Za-z0-9._-]+)['"]/g,
  /\b(?:langPackKey|langKey|titleLangKey|headerLangPackKey|subtitleLangKey|placeholderLangKey|descriptionLangKey|errorLangKey|emptyLangKey|confirmLangKey|cancelLangKey)\s*:\s*['"]([A-Z][A-Za-z0-9._-]+)['"]/g
];

// False-positive non-translation identifiers (events, error codes, constructors, CSS/HTTP tokens, etc.)
const IGNORED_KEYS = new Set([
  'GET', 'POST', 'HEAD', 'PUT', 'DELETE', 'PATCH', 'OPTIONS',
  'UTF-8', 'ASCII', 'JSON', 'HTML', 'SVG', 'PNG', 'JPEG', 'WEBP', 'MP4', 'OGG',
  'Enter', 'Escape', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Backspace', 'Home', 'End', 'PageUp', 'PageDown',
  'Error', 'TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'AbortError',
  'Object', 'Array', 'String', 'Number', 'Boolean', 'Promise', 'Map', 'Set', 'Date', 'RegExp', 'Function',
  'Telegram', 'WhatsApp', 'Reddit', 'Ugram', 'Desktop', 'Web', 'Android', 'iOS', 'Linux', 'Windows', 'macOS'
]);

const SKIP_DIRS = new Set(['tests', 'vendor', 'scripts', 'proto', 'mock']);

function walkSourceFiles(dir, out = []) {
  for(const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    if(entry.isDirectory()) {
      if(SKIP_DIRS.has(entry.name)) continue;
      walkSourceFiles(path.join(dir, entry.name), out);
    } else if(/\.(?:js|mjs|ts|vue)$/.test(entry.name) && !/\.test\./.test(entry.name) && !/E2eHarness\.js$/.test(entry.name) && !/ContractHarness\.vue$/.test(entry.name)) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

export async function loadDefinedTranslationKeys(rootDir = ROOT) {
  const [langMod, langSignMod] = await Promise.all([
    import(pathToFileURL(path.join(rootDir, 'src/lang.js')).href),
    import(pathToFileURL(path.join(rootDir, 'src/langSign.js')).href)
  ]);
  const defined = new Set([
    ...Object.keys(langMod.default || {}),
    ...Object.keys(langSignMod.default || {})
  ]);
  return defined;
}

export async function auditTranslations(rootDir = ROOT) {
  const defined = await loadDefinedTranslationKeys(rootDir);
  const files = walkSourceFiles(path.join(rootDir, 'src'));
  const missingByKey = new Map();

  for(const filePath of files) {
    if(filePath.endsWith('src/lang.js') || filePath.endsWith('src/langSign.js')) continue;
    const source = fs.readFileSync(filePath, 'utf8');
    const rel = path.relative(rootDir, filePath);

    for(const pattern of KEY_PATTERNS) {
      pattern.lastIndex = 0;
      let match;
      while((match = pattern.exec(source)) !== null) {
        const key = match[1];
        if(defined.has(key) || IGNORED_KEYS.has(key)) continue;
        // Skip obvious file paths, MIME-like, or single-letter tokens
        if(key.length < 3 || key.includes('/') || key.endsWith('.js') || key.endsWith('.vue')) continue;
        // Skip ALL_CAPS MTProto/RPC error codes (e.g. FLOOD_WAIT, PEER_ID_INVALID)
        if(/^[A-Z0-9_]+$/.test(key) && key.includes('_')) continue;
        // Skip keys immediately followed by dynamic concatenation like t('Foo.' + x)
        const afterQuote = source.slice(match.index + match[0].length, match.index + match[0].length + 6).trimStart();
        if(afterQuote.startsWith('+')) continue;

        let refs = missingByKey.get(key);
        if(!refs) {
          refs = [];
          missingByKey.set(key, refs);
        }
        if(refs.length < 3) {
          const line = source.slice(0, match.index).split('\n').length;
          refs.push(`${rel}:${line}`);
        }
      }
    }
  }

  const missing = [...missingByKey.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, refs]) => ({key, refs}));

  return {
    definedCount: defined.size,
    scannedFiles: files.length,
    missingCount: missing.length,
    missing
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if(isMain) {
  const report = await auditTranslations();
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.missingCount === 0 ? 0 : 1);
}
