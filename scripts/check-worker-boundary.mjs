#!/usr/bin/env node

import {providerRoot} from '../src/startup/provider.mjs';
import {existsSync, readdirSync, readFileSync, statSync} from 'node:fs';
import {dirname, extname, join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {loadParser, relativePosix, ROOT} from './api-registry/extractor.mjs';

const ALIAS_PREFIXES = [
  ['@provider/', providerRoot + '/'],
  ['@provider', providerRoot],
  ['@backend/', 'src/backend/'],
  ['@backend', 'src/backend'],
  ['@components/', 'src/components/'],
  ['@components', 'src/components'],
  ['@helpers/', 'src/helpers/'],
  ['@helpers', 'src/helpers'],
  ['@hooks/', 'src/hooks/'],
  ['@hooks', 'src/hooks'],
  ['@stores/', 'src/stores/'],
  ['@stores', 'src/stores'],
  ['@appManagers/', 'src/lib/appManagers/'],
  ['@appManagers', 'src/lib/appManagers'],
  ['@richTextProcessor/', 'src/lib/richTextProcessor/'],
  ['@richTextProcessor', 'src/lib/richTextProcessor'],
  ['@customEmoji/', 'src/lib/customEmoji/'],
  ['@customEmoji', 'src/lib/customEmoji'],
  ['@lib/', 'src/lib/'],
  ['@lib', 'src/lib'],
  ['@environment/', 'src/environment/'],
  ['@environment', 'src/environment'],
  ['@config/', 'src/config/'],
  ['@config', 'src/config'],
  ['@vendor/', 'src/vendor/'],
  ['@vendor', 'src/vendor'],
  ['@/', 'src/']
];

const RESOLVE_EXTENSIONS = ['.js', '.mjs', '.ts', '.tsx', '.vue', '.json'];

export const FORBIDDEN_PREFIXES = Object.freeze([
  'src/components/',
  'src/stores/',
  'src/vue/',
  'src/pages/',
  'src/hooks/',
  'src/lib/apiManagerProxy/'
]);

export const FORBIDDEN_EXACT_FILES = Object.freeze([
  'src/lib/apiManagerProxy.js'
]);

// OffscreenCanvas/WebGL spoiler worker lives under src/components/ and imports its own pure helpers there.
const SPOILER_WORKER_SELF_ALLOWED = new Set([
  'src/components/spoilerRenderer.worker.js',
  'src/components/dotRendererCore.js',
  'src/components/spoilerRenderer/shared.js',
  'src/components/spoilerRenderer/mediaRenderer.js',
  'src/components/spoilerRenderer/overlayRenderer.js',
  'src/components/dynamicVirtualList/lowerBound.js',
  'src/components/messageSpoilerOverlay/drawImageFromSource.js'
]);

const WORKER_ENTRY_RE = /\.(?:worker|service)\.(?:js|mjs|ts)$/;

function stripQueryAndHash(specifier) {
  const qIdx = specifier.indexOf('?');
  const hIdx = specifier.indexOf('#');
  let end = specifier.length;
  if(qIdx !== -1 && qIdx < end) end = qIdx;
  if(hIdx !== -1 && hIdx < end) end = hIdx;
  return specifier.slice(0, end);
}

function walkAst(node, visit) {
  if(!node || typeof node !== 'object') return;
  if(node.type) visit(node);
  for(const [key, value] of Object.entries(node)) {
    if(key === 'loc' || key === 'start' || key === 'end' || key === 'tokens' || key === 'comments' || key === 'errors') {
      continue;
    }
    if(Array.isArray(value)) {
      for(const child of value) walkAst(child, visit);
    } else if(value && typeof value === 'object') {
      walkAst(value, visit);
    }
  }
}

export function extractImportSpecifiers(source, file, parser = loadParser(ROOT)) {
  if(!source || !source.trim()) return [];
  const ext = extname(file).toLowerCase();
  if(ext === '.json' || ext === '.scss' || ext === '.css' || ext === '.wasm' || ext === '.svg' || ext === '.png') {
    return [];
  }
  const plugins = [
    'jsx',
    'importAttributes',
    'decorators-legacy',
    'classProperties',
    'objectRestSpread',
    'optionalChaining',
    'topLevelAwait'
  ];
  if(ext === '.ts' || ext === '.tsx') plugins.push('typescript');

  let ast;
  try {
    ast = parser.parse(source, {
      sourceType: 'unambiguous',
      allowAwaitOutsideFunction: true,
      allowReturnOutsideFunction: true,
      errorRecovery: true,
      plugins
    });
  } catch {
    return [];
  }

  const specifiers = [];
  walkAst(ast, (node) => {
    if(
      (node.type === 'ImportDeclaration' || node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') &&
      typeof node.source?.value === 'string'
    ) {
      specifiers.push(node.source.value);
    } else if(node.type === 'ImportExpression' && node.source?.type === 'StringLiteral') {
      specifiers.push(node.source.value);
    } else if(
      node.type === 'CallExpression' &&
      node.callee?.type === 'Import' &&
      node.arguments[0]?.type === 'StringLiteral'
    ) {
      specifiers.push(node.arguments[0].value);
    }
  });
  return specifiers;
}

function tryResolveFile(candidateAbs, root) {
  if(existsSync(candidateAbs)) {
    const st = statSync(candidateAbs);
    if(st.isFile()) return relativePosix(root, candidateAbs);
    if(st.isDirectory()) {
      for(const ext of RESOLVE_EXTENSIONS) {
        const idx = join(candidateAbs, 'index' + ext);
        if(existsSync(idx) && statSync(idx).isFile()) {
          return relativePosix(root, idx);
        }
      }
    }
  }
  for(const ext of RESOLVE_EXTENSIONS) {
    const withExt = candidateAbs + ext;
    if(existsSync(withExt) && statSync(withExt).isFile()) {
      return relativePosix(root, withExt);
    }
  }
  return null;
}

export function resolveImport(rawSpecifier, fromRelFile, root = ROOT) {
  if(!rawSpecifier || typeof rawSpecifier !== 'string') return null;
  const specifier = stripQueryAndHash(rawSpecifier);
  if(!specifier) return null;

  for(const [alias, target] of ALIAS_PREFIXES) {
    if(specifier === alias) {
      return tryResolveFile(join(root, target), root);
    }
    if(alias.endsWith('/') && specifier.startsWith(alias)) {
      return tryResolveFile(join(root, target + specifier.slice(alias.length)), root);
    }
  }

  if(specifier.startsWith('./') || specifier.startsWith('../') || specifier === '.' || specifier === '..') {
    const fromDir = dirname(join(root, fromRelFile));
    return tryResolveFile(resolve(fromDir, specifier), root);
  }

  return null;
}

export function isForbiddenWorkerTarget(relPath, entryRelPath) {
  if(entryRelPath === 'src/components/spoilerRenderer.worker.js' && SPOILER_WORKER_SELF_ALLOWED.has(relPath)) {
    return false;
  }
  if(FORBIDDEN_EXACT_FILES.includes(relPath)) return true;
  return FORBIDDEN_PREFIXES.some((prefix) => relPath.startsWith(prefix));
}

function walkDir(dir, root, out) {
  if(!existsSync(dir)) return;
  for(const entry of readdirSync(dir, {withFileTypes: true})) {
    if(entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git' || entry.name === 'vendor') {
      continue;
    }
    const full = join(dir, entry.name);
    if(entry.isDirectory()) {
      walkDir(full, root, out);
    } else if(entry.isFile()) {
      const rel = relativePosix(root, full);
      if(!rel.includes('.test.') && WORKER_ENTRY_RE.test(rel)) {
        out.push(rel);
      }
    }
  }
}

export function discoverWorkerEntries(root = ROOT) {
  const entries = new Set();
  if(existsSync(join(root, 'sw.js'))) {
    entries.add('sw.js');
  }
  const found = [];
  walkDir(join(root, 'src'), root, found);
  for(const rel of found) {
    entries.add(rel);
  }
  // Also include classic ?worker targets that don't match *.worker.* naming
  const encryptWorker = 'src/lib/calls/e2e/encryptWorker.js';
  if(existsSync(join(root, encryptWorker))) {
    entries.add(encryptWorker);
  }
  return Array.from(entries).sort();
}

export function checkWorkerBoundary(root = ROOT, {entries, parser = loadParser(ROOT)} = {}) {
  const workerEntries = entries || discoverWorkerEntries(root);
  const importCache = new Map();
  const violations = [];
  let filesScanned = 0;

  const getImports = (relFile) => {
    if(importCache.has(relFile)) return importCache.get(relFile);
    const abs = join(root, relFile);
    if(!existsSync(abs) || !statSync(abs).isFile()) {
      importCache.set(relFile, []);
      return [];
    }
    ++filesScanned;
    const src = readFileSync(abs, 'utf8');
    const specs = extractImportSpecifiers(src, relFile, parser);
    const resolved = [];
    for(const spec of specs) {
      const target = resolveImport(spec, relFile, root);
      if(target) resolved.push(target);
    }
    importCache.set(relFile, resolved);
    return resolved;
  };

  for(const entry of workerEntries) {
    const visited = new Set([entry]);
    const queue = [[entry]];

    while(queue.length > 0) {
      const chain = queue.shift();
      const current = chain[chain.length - 1];
      const deps = getImports(current);
      for(const dep of deps) {
        if(visited.has(dep)) continue;
        visited.add(dep);
        const nextChain = [...chain, dep];
        if(isForbiddenWorkerTarget(dep, entry)) {
          violations.push({
            entry,
            target: dep,
            chain: nextChain
          });
          // Do not traverse past a forbidden UI module; we already reported the entry point into UI.
          continue;
        }
        queue.push(nextChain);
      }
    }
  }

  return {
    ok: violations.length === 0,
    entries: workerEntries,
    filesScanned,
    violations
  };
}

export function run(argv = process.argv.slice(2)) {
  const json = argv.includes('--json');
  const start = performance.now();
  const result = checkWorkerBoundary(ROOT);
  const durationMs = Math.round(performance.now() - start);

  if(json) {
    process.stdout.write(`${JSON.stringify({...result, durationMs}, null, 2)}\n`);
  } else {
    process.stdout.write(
      `worker-boundary (${result.entries.length} entries, ${result.filesScanned} files scanned in ${durationMs}ms): ` +
      `${result.violations.length} violation(s)\n`
    );
    for(const v of result.violations) {
      process.stderr.write(`  [FORBIDDEN] ${v.entry} -> ${v.target}\n    chain: ${v.chain.join(' -> ')}\n`);
    }
  }

  return result.ok ? 0 : 1;
}

if(process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = run();
}
