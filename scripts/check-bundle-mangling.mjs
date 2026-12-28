#!/usr/bin/env node
/**
 * Post-build guard for miscompilations only the production bundle can have. Both
 * of the classes it covers have already shipped and were found by hand.
 *
 * 1. The minifier binds an identifier read from a DEFAULT VALUE — a parameter
 *    default, a destructuring default, a class field initializer — to the wrong
 *    symbol, while the surrounding function body keeps the correct name. The
 *    emitted code then reads a property off an unrelated module-level binding,
 *    usually `undefined`. `getNearestStory(next, loop, offsetIndex = state.index)`
 *    in src/components/stories/store.tsx came out as `(e, t, n = ep.index, ...)`,
 *    where `ep` is clientPip's module-level `state`, and opening a story threw
 *    "Cannot read properties of undefined (reading 'index')".
 *
 *    Detection needs no knowledge of the trigger: for every identifier sitting in
 *    such a default, ask the source map which source variable it came from, then
 *    check how that same variable is spelled everywhere else in the chunk. One
 *    dominant spelling plus a stray one in the default is the signature.
 *
 * 2. A lone surrogate in a folded string constant gets re-encoded as U+FFFD,
 *    which is what silently killed every astral emoji in the worker chunk. Any
 *    replacement character in a chunk means some literal lost its content — we
 *    author none of them, so the count must stay zero.
 *
 * Usage: node scripts/check-bundle-mangling.mjs [dist]
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_TABLE = new Int8Array(128).fill(-1);
for(let i = 0; i < B64.length; ++i) {
  B64_TABLE[B64.charCodeAt(i)] = i;
}

function isIdentCharCode(c) {
  return (c >= 65 && c <= 90) ||
    (c >= 97 && c <= 122) ||
    (c >= 48 && c <= 57) ||
    c === 95 ||
    c === 36;
}

function readIdentifierAt(line, column) {
  if(line === undefined || column >= line.length) return;
  const first = line.charCodeAt(column);
  if(!isIdentCharCode(first) || (first >= 48 && first <= 57)) return;
  if(column > 0 && line.charCodeAt(column - 1) === 46) return; // * a property, not a reference
  let end = column + 1;
  while(end < line.length && isIdentCharCode(line.charCodeAt(end))) ++end;
  return line.slice(column, end);
}

const SKIPPED_KEYS = new Set(['start', 'end', 'loc', 'range', 'parent']);

function collectReferences(node, out) {
  if(!node || typeof node.type !== 'string') return;

  switch(node.type) {
    case 'Identifier':
      out.push(node);
      return;
    case 'MemberExpression':
      collectReferences(node.object, out);
      if(node.computed) collectReferences(node.property, out);
      return;
    case 'Property':
      if(node.computed) collectReferences(node.key, out);
      collectReferences(node.value, out);
      return;
  }

  for(const key in node) {
    if(SKIPPED_KEYS.has(key)) continue;
    const value = node[key];
    if(Array.isArray(value)) value.forEach((child) => collectReferences(child, out));
    else collectReferences(value, out);
  }
}

function collectDefaultScopes(ast) {
  const out = [];
  const visit = (node) => {
    if(!node || typeof node.type !== 'string') return;

    // * every scope the minifier resolves separately from the surrounding function body
    if(node.type === 'AssignmentPattern') collectReferences(node.right, out);
    else if(node.type === 'PropertyDefinition' && node.value) collectReferences(node.value, out);
    else if(node.type === 'StaticBlock') collectReferences(node, out);

    for(const key in node) {
      if(SKIPPED_KEYS.has(key)) continue;
      const value = node[key];
      if(Array.isArray(value)) value.forEach(visit);
      else visit(value);
    }
  };

  visit(ast);
  return out;
}

function makeOffsetToPosition(code) {
  const lineStarts = [0];
  for(let i = 0; i < code.length; ++i) {
    if(code.charCodeAt(i) === 10) lineStarts.push(i + 1);
  }

  return (offset) => {
    let low = 0, high = lineStarts.length - 1;
    while(low < high) {
      const mid = (low + high + 1) >> 1;
      if(lineStarts[mid] <= offset) low = mid;
      else high = mid - 1;
    }

    return {line: low + 1, column: offset - lineStarts[low]};
  };
}

function scanMappings(mappings, map, lines, neededPositions, byPosition, spellings) {
  const len = mappings.length;
  const names = map.names;
  const sources = map.sources;
  const nameStride = Math.max(names.length, 1);
  let genLine = 1, genCol = 0, srcIdx = 0, srcLine = 0, srcCol = 0, nameIdx = 0;
  let i = 0;

  while(i < len) {
    const ch = mappings.charCodeAt(i);
    if(ch === 59) { // ';'
      ++genLine;
      genCol = 0;
      ++i;
      continue;
    }
    if(ch === 44) { // ','
      ++i;
      continue;
    }

    let fieldCount = 0;
    let f0 = 0, f1 = 0, f2 = 0, f3 = 0, f4 = 0;
    let value = 0, shift = 0;
    while(i < len) {
      const c = mappings.charCodeAt(i);
      if(c === 44 || c === 59) break;
      ++i;
      const digit = c < 128 ? B64_TABLE[c] : -1;
      if(digit < 0) break;
      value += (digit & 31) << shift;
      if(digit & 32) {
        shift += 5;
        continue;
      }
      const decoded = (value & 1) ? -(value >> 1) : (value >> 1);
      if(fieldCount === 0) f0 = decoded;
      else if(fieldCount === 1) f1 = decoded;
      else if(fieldCount === 2) f2 = decoded;
      else if(fieldCount === 3) f3 = decoded;
      else if(fieldCount === 4) f4 = decoded;
      ++fieldCount;
      value = shift = 0;
    }

    genCol += f0;
    if(fieldCount > 3) {
      srcIdx += f1;
      srcLine += f2;
      srcCol += f3;
    }

    if(fieldCount > 4) {
      nameIdx += f4;
      const name = names[nameIdx];
      const source = sources[srcIdx];
      if(!name || source === undefined) continue;
      const token = readIdentifierAt(lines[genLine - 1], genCol);
      if(!token || token === name) continue; // * not mangled: a property or a preserved name
      const key = srcIdx * nameStride + nameIdx;
      const posKey = genLine + ':' + genCol;
      if(neededPositions.has(posKey)) {
        byPosition.set(posKey, {source, name, line: srcLine + 1, key});
      }
      let counts = spellings.get(key);
      if(!counts) spellings.set(key, counts = new Map());
      counts.set(token, (counts.get(token) || 0) + 1);
    }
  }
}

function checkChunkSync(dir, file, hasMap, parseAst) {
  const code = fs.readFileSync(path.join(dir, file), 'utf8');
  const offenders = [];

  if(code.includes('\uFFFD')) {
    const replacementCharacters = (code.match(/\uFFFD/g) || []).length;
    offenders.push(
      `${file}: ${replacementCharacters} U+FFFD — a string literal lost content, most likely a lone ` +
      'surrogate re-encoded as UTF-8; keep the literal pure ASCII'
    );
  }

  if(!hasMap) {
    return offenders;
  }

  const ast = parseAst(code);
  const defaultRefs = collectDefaultScopes(ast);
  if(!defaultRefs.length) {
    return offenders;
  }

  const map = JSON.parse(fs.readFileSync(path.join(dir, file + '.map'), 'utf8'));
  const lines = code.split('\n');
  const toPosition = makeOffsetToPosition(code);

  const positionedRefs = defaultRefs.map((reference) => {
    const {line, column} = toPosition(reference.start);
    const posKey = line + ':' + column;
    return {reference, posKey};
  });
  const neededPositions = new Set(positionedRefs.map((entry) => entry.posKey));

  // * how every source variable is spelled in this chunk: key -> spelling -> count
  const spellings = new Map();
  // * genLine:genCol -> the source variable one emitted token came from
  const byPosition = new Map();
  scanMappings(map.mappings, map, lines, neededPositions, byPosition, spellings);

  for(const {reference, posKey} of positionedRefs) {
    const mapped = byPosition.get(posKey);
    if(!mapped || mapped.name === reference.name) continue;

    const counts = [...spellings.get(mapped.key)].sort((a, b) => b[1] - a[1]);
    const [dominant, dominantCount] = counts[0];
    if(dominant === reference.name || dominantCount < 5) continue;

    offenders.push(
      `${file}: '${mapped.name}' (${mapped.source}:${mapped.line}) is '${reference.name}' in a default ` +
      `value but '${dominant}' in ${dominantCount} other places — resolve the default in the body instead`
    );
  }

  return offenders;
}

if(!isMainThread && workerData?.checkBundleWorker) {
  const {parseAst} = await import('vite');
  const offenders = [];
  for(const item of workerData.items) {
    const chunkOffenders = checkChunkSync(workerData.dir, item.file, item.hasMap, parseAst);
    if(chunkOffenders.length) {
      offenders.push(...chunkOffenders);
    }
  }
  parentPort.postMessage(offenders);
}

export async function checkBundleMangling(dir = 'dist') {
  const entries = fs.readdirSync(dir);
  const mapSet = new Set(entries.filter((file) => file.endsWith('.js.map')));
  const jsFiles = entries.filter((file) => file.endsWith('.js'));
  const mappedCount = jsFiles.filter((file) => mapSet.has(file + '.map')).length;

  // Fast path when no sourcemaps were emitted (e.g. NO_SOURCEMAP=1): only check U+FFFD
  if(!mappedCount) {
    const offenders = [];
    for(const file of jsFiles) {
      const chunkOffenders = checkChunkSync(dir, file, false, null);
      if(chunkOffenders.length) {
        offenders.push(...chunkOffenders);
      }
    }
    return {totalChunks: jsFiles.length, mappedCount: 0, offenders};
  }

  const workerCount = Math.min(4, Math.max(1, os.availableParallelism()), jsFiles.length);
  if(workerCount <= 1) {
    const {parseAst} = await import('vite');
    const offenders = jsFiles.flatMap((file) => checkChunkSync(dir, file, mapSet.has(file + '.map'), parseAst));
    return {totalChunks: jsFiles.length, mappedCount, offenders};
  }

  // Greedy largest-first bin-packing by JS file size so huge chunks run in parallel
  const sized = jsFiles.map((file) => ({
    file,
    hasMap: mapSet.has(file + '.map'),
    size: fs.statSync(path.join(dir, file)).size
  })).sort((a, b) => b.size - a.size);

  const buckets = Array.from({length: workerCount}, () => ({weight: 0, items: []}));
  for(const item of sized) {
    let lightest = buckets[0];
    for(let i = 1; i < buckets.length; ++i) {
      if(buckets[i].weight < lightest.weight) lightest = buckets[i];
    }
    lightest.items.push({file: item.file, hasMap: item.hasMap});
    lightest.weight += item.size;
  }

  const selfPath = fileURLToPath(import.meta.url);
  const results = await Promise.all(
    buckets.filter((bucket) => bucket.items.length).map((bucket) => new Promise((resolve, reject) => {
      const worker = new Worker(selfPath, {
        workerData: {
          checkBundleWorker: true,
          dir,
          items: bucket.items
        }
      });
      worker.on('message', resolve);
      worker.on('error', reject);
      worker.on('exit', (code) => {
        if(code !== 0) reject(new Error(`check-bundle-mangling worker exited with code ${code}`));
      });
    }))
  );

  return {
    totalChunks: jsFiles.length,
    mappedCount,
    offenders: results.flat()
  };
}

const scriptPath = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href;

if(isMainThread && import.meta.url === scriptPath) {
  const dir = process.argv[2] || 'dist';
  const {totalChunks, mappedCount, offenders} = await checkBundleMangling(dir);
  if(offenders.length) {
    console.error(
      `\nThe production bundle is miscompiled in ${offenders.length} place(s):\n` +
      offenders.map((offender) => '  ' + offender).join('\n') + '\n'
    );
    process.exit(1);
  }

  if(mappedCount) {
    console.log(`checked ${totalChunks} chunks (${mappedCount} with sourcemaps), no miscompiled defaults and no lost string literals`);
  } else {
    console.log(`checked ${totalChunks} chunks (no sourcemaps — verified no lost string literals)`);
  }
}
