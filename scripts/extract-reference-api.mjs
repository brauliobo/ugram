#!/usr/bin/env node

/**
 * Extract direct MTProto method references from official client source trees.
 *
 * The output intentionally follows api-registry.mjs's client-extracts format
 * so it can be fed straight into `--references`. This is a source inventory,
 * not a feature-completeness claim: generated methods and transport helpers
 * are still retained, and callers should review the resulting reference-gap
 * rows before implementing anything.
 */

import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {extname, join, relative, resolve, sep} from 'node:path';
import {pathToFileURL} from 'node:url';

const SOURCE_EXTENSIONS = new Set(['.c', '.cc', '.cpp', '.h', '.hpp', '.m', '.mm', '.swift']);
const SKIP_DIRECTORIES = new Set(['.git', '.build', 'build', 'cmake-build-debug', 'cmake-build-release', 'node_modules', 'DerivedData']);
const SWIFT_METHOD_RE = /\bApi\.functions\.([A-Za-z_]\w*)\.([A-Za-z_]\w*)\s*\(/g;
const TDESKTOP_METHOD_RE = /\bMTP([a-z][A-Za-z0-9]*)_([A-Z][A-Za-z0-9]*)\s*\(/g;
const TDESKTOP_ROOT_METHOD_RE = /\bMTP([a-z][A-Za-z0-9]*)\s*\(/g;

function lineAt(source, offset) {
  let line = 1;
  for(let index = 0; index < offset; ++index) {
    if(source.charCodeAt(index) === 10) ++line;
  }
  return line;
}

function maskComments(source, language) {
  const output = [...source];
  let state = 'code';
  let quote = null;
  let blockDepth = 0;
  for(let index = 0; index < source.length; ++index) {
    const character = source[index];
    const next = source[index + 1];
    if(state === 'line') {
      if(character === '\n') state = 'code';
      else output[index] = ' ';
      continue;
    }
    if(state === 'block') {
      if(character === '/' && next === '*') {
        output[index] = output[index + 1] = ' ';
        ++index;
        ++blockDepth;
      }
      else if(character === '*' && next === '/') {
        output[index] = output[index + 1] = ' ';
        ++index;
        if(--blockDepth === 0) state = 'code';
      }
      else if(character !== '\n') output[index] = ' ';
      continue;
    }
    if(state === 'string') {
      if(character === '\n' && language === 'cpp') state = 'code';
      else if(character === '\\') {
        output[index] = ' ';
        if(index + 1 < source.length && source[index + 1] !== '\n') output[++index] = ' ';
      }
      else if(character === quote) {
        output[index] = ' ';
        state = 'code';
        quote = null;
      }
      else if(character !== '\n') output[index] = ' ';
      continue;
    }
    if(character === '/' && next === '/') {
      output[index] = output[index + 1] = ' ';
      ++index;
      state = 'line';
    }
    else if(character === '/' && next === '*') {
      output[index] = output[index + 1] = ' ';
      ++index;
      blockDepth = 1;
      state = 'block';
    }
    else if(character === '"' || character === '\'') {
      output[index] = ' ';
      quote = character;
      state = 'string';
    }
  }
  return output.join('');
}

function relativePosix(root, path) {
  return relative(root, path).split(sep).join('/');
}

function listSourceFiles(root) {
  const files = [];
  const visit = directory => {
    for(const entry of readdirSync(directory, {withFileTypes: true})) {
      if(entry.isDirectory()) {
        if(SKIP_DIRECTORIES.has(entry.name)) continue;
        visit(resolve(directory, entry.name));
        continue;
      }
      const path = resolve(directory, entry.name);
      if(SOURCE_EXTENSIONS.has(extname(path).toLowerCase())) files.push(path);
    }
  };
  visit(resolve(root));
  return files.sort();
}

function gitRevision(root) {
  try {
    return execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
  }
  catch{
    return null;
  }
}

function desktopApiMethods(root) {
  const candidates = [
    join(root, 'Telegram', 'SourceFiles', 'mtproto', 'scheme', 'api.tl'),
    join(root, 'SourceFiles', 'mtproto', 'scheme', 'api.tl')
  ];
  const path = candidates.find(candidate => existsSync(candidate));
  if(!path) return null;
  const source = readFileSync(path, 'utf8');
  const marker = source.indexOf('---functions---');
  if(marker < 0) return null;
  const methods = new Set();
  const functions = source.slice(marker);
  for(const match of functions.matchAll(/^([a-z][A-Za-z0-9_]*)(?:\.([a-z][A-Za-z0-9_]*))?#/gm)) {
    methods.add(match[2] ? `${match[1]}.${match[2]}` : match[1]);
  }
  return methods;
}

function normalizeMethod(namespace, method) {
  return `${namespace}.${method[0].toLowerCase()}${method.slice(1)}`;
}

function extractClient(client, root) {
  const callSites = [];
  const seen = new Set();
  const files = listSourceFiles(root);
  const swiftClient = client.toLowerCase().includes('swift');
  const desktopClient = client.toLowerCase().includes('desktop');
  const desktopMethods = desktopClient ? desktopApiMethods(root) : null;
  for(const path of files) {
    const extension = extname(path).toLowerCase();
    if(swiftClient && extension !== '.swift') continue;
    if(desktopClient && extension === '.swift') continue;
    const source = readFileSync(path, 'utf8');
    const language = extension === '.swift' ? 'swift' : 'cpp';
    const masked = maskComments(source, language);
    const regexes = language === 'swift'
      ? [SWIFT_METHOD_RE]
      : [TDESKTOP_METHOD_RE, TDESKTOP_ROOT_METHOD_RE];
    for(const regex of regexes) {
      regex.lastIndex = 0;
      for(const match of masked.matchAll(regex)) {
        const method = language === 'swift'
          ? normalizeMethod(match[1], match[2])
          : regex === TDESKTOP_METHOD_RE
            ? normalizeMethod(match[1], match[2])
            : match[1];
        if(desktopMethods && language === 'cpp' && !desktopMethods.has(method)) continue;
        const key = `${method}\0${relativePosix(root, path)}\0${lineAt(source, match.index)}`;
        if(seen.has(key)) continue;
        seen.add(key);
        callSites.push({
          method,
          path: relativePosix(root, path),
          line: lineAt(source, match.index),
          source: client
        });
      }
    }
  }
  callSites.sort((left, right) => left.method.localeCompare(right.method) || left.path.localeCompare(right.path) || left.line - right.line);
  return {
    client,
    source: 'reference',
    revision: gitRevision(root),
    api_layer: null,
    file_count: files.length,
    called_methods: [...new Set(callSites.map(site => site.method))].sort(),
    call_sites: callSites
  };
}

function parseArgs(argv) {
  const options = {};
  for(let index = 0; index < argv.length; ++index) {
    const argument = argv[index];
    if(argument === '--json') options.json = true;
    else if(argument === '--client') {
      const value = argv[++index];
      const separator = value?.indexOf('=');
      if(!value || separator <= 0) throw new Error('--client expects NAME=PATH');
      const name = value.slice(0, separator);
      const path = resolve(value.slice(separator + 1));
      if(!existsSync(path)) throw new Error(`client source not found: ${path}`);
      (options.clients ||= []).push({name, path});
    }
    else if(argument === '--help' || argument === '-h') options.help = true;
    else throw new Error(`unknown argument: ${argument}`);
  }
  return options;
}

function printHelp() {
  process.stdout.write(`Usage: node scripts/extract-reference-api.mjs --client NAME=PATH [--client NAME=PATH]\n\n` +
    'Extract direct Api.functions.* (Swift) and MTPnamespace_Method (Desktop) calls.\n' +
    'Output is compatible with scripts/api-registry.mjs --references.\n');
}

export function extractReferences(clients) {
  if(!clients?.length) throw new Error('at least one --client NAME=PATH is required');
  const sources = {};
  for(const client of clients) sources[client.name] = extractClient(client.name, client.path);
  return {clients: sources};
}

export function run(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  if(options.help) {
    printHelp();
    return 0;
  }
  const references = extractReferences(options.clients);
  process.stdout.write(`${JSON.stringify(references, null, 2)}\n`);
  return 0;
}

if(process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    process.exitCode = run();
  }
  catch(error) {
    process.stderr.write(`reference-api: ${error.message}\n`);
    process.exitCode = 1;
  }
}
