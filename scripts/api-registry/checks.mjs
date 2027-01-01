import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {listProductionFiles, relativePosix, ROOT, UI_PREFIXES} from './extractor.mjs';

export function extractMethodBody(source, methodName) {
  const match = source.match(new RegExp(`\\n {2,4}(?:async\\s+)?${methodName}\\s*\\([^\\n]*\\)\\s*\\{`));
  if(!match) return;
  const start = match.index + match[0].length - 1;
  let depth = 0;
  let quote = '';
  for(let index = start; index < source.length; ++index) {
    const char = source[index];
    if(quote) {
      if(char === '\\') {
        ++index;
        continue;
      }
      if(char === quote) quote = '';
      continue;
    }
    if(char === '\'' || char === '"' || char === '`') {
      quote = char;
      continue;
    }
    if(char === '{') ++depth;
    else if(char === '}') {
      --depth;
      if(!depth) return source.slice(start, index + 1);
    }
  }
}

const HOT_PATH_READS = [
  ['src/components/chat/input.js', 'finishPeerChange'],
  ['src/components/chat/topbar.js', 'finishPeerChange'],
  ['src/components/chat/bubbles.js', 'finishPeerChange'],
  ['src/components/chat/chat.js', 'finishPeerChange'],
  ['src/components/chat/chat.js', 'onChangePeer'],
  ['src/lib/appDialogsManager.js', 'onStateLoaded'],
  ['src/components/autonomousDialogList/base.js', 'preloadDialogs']
];

const MANAGER_READ_RE = /await\s+(?:m\()?this\.(?:chat\.)?managers\.(?:acknowledged\.)?(?:app|dialogs)|await\s+wrapPromiseWithMiddleware\(this\.xd\.preloadDialogs|Promise\.all\(\[[\s\S]{0,400}?this\.(?:chat\.)?managers\./;

const UI_ACKNOWLEDGED_PATHS = [
  ...UI_PREFIXES,
  'src/lib/appImManager.js',
  'src/lib/appDialogsManager.js',
  'src/helpers/dom/createStickersContextMenu.js'
];
const UI_ACKNOWLEDGED_RE = /managers\.acknowledged|modifyAckedPromise/;

export function isUiAcknowledgedPath(path) {
  return UI_ACKNOWLEDGED_PATHS.some((prefix) => path === prefix || path.startsWith(prefix));
}

export function findUiAcknowledgedReads(root = ROOT) {
  return listProductionFiles(join(root, 'src')).flatMap((path) => {
    const file = relativePosix(root, path);
    if(!isUiAcknowledgedPath(file) || file.endsWith('modifyAckedResult.js')) return [];
    return UI_ACKNOWLEDGED_RE.test(readFileSync(path, 'utf8')) ? [{file}] : [];
  });
}

export function findHotPathManagerReadAwaits(root = ROOT) {
  return HOT_PATH_READS.flatMap(([file, method]) => {
    const source = readFileSync(join(root, file), 'utf8');
    const body = extractMethodBody(source, method);
    if(!body || !MANAGER_READ_RE.test(body)) return [];
    return [{file, method}];
  });
}

export function validateRegistry(registry) {
  const failures = [];
  if(registry.checks.unknown_methods.length) failures.push(`unknown API methods: ${registry.checks.unknown_methods.join(', ')}`);
  if(registry.checks.unknown_exclusions.length) failures.push(`unknown exclusions: ${registry.checks.unknown_exclusions.join(', ')}`);
  if(registry.checks.ui_raw_invoke_api.length) {
    const locations = registry.checks.ui_raw_invoke_api.map(site => `${site.path}:${site.line}`).join(', ');
    failures.push(`UI raw invokeApi calls: ${locations}`);
  }
  if(registry.checks.hot_path_manager_reads?.length) {
    const locations = registry.checks.hot_path_manager_reads.map(site => `${site.file}:${site.method}`).join(', ');
    failures.push(`chat-open manager read awaits: ${locations}`);
  }
  if(registry.checks.ui_acknowledged_reads?.length) {
    const locations = registry.checks.ui_acknowledged_reads.map(site => site.file).join(', ');
    failures.push(`UI acknowledged reads: ${locations}`);
  }
  return failures;
}

export function checkSupportedMethods(registry) {
  const path = 'scripts/api-registry/supported-methods.txt';
  const recorded = new Set(readFileSync(join(ROOT, path), 'utf8').trim().split('\n'));
  const supported = new Set(registry.methods.filter(entry => entry.status === 'used').map(entry => entry.method));
  const missing = [...recorded].filter(method => !supported.has(method));
  const added = [...supported].filter(method => !recorded.has(method));
  const failures = [];
  if(missing.length) {
    failures.push(
      `lost API support for ${missing.join(', ')}. Restore the request in its manager or ` +
      `explicitly remove it from ${path} and explain why in the commit.`
    );
  }
  if(added.length) failures.push(`record new API support for ${added.join(', ')} in ${path}`);
  return failures;
}
