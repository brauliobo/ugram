#!/usr/bin/env node

/**
 * Build a small, schema-backed MTProto API registry without running Vite.
 *
 * The extractor follows the finite-branch rules used by the parity audit:
 * literal calls are direct, object-form manager calls are indirect, and
 * finite conditional/alias values are marked dynamic. Generic forwarding
 * methods stay as unresolved plumbing and are not counted as API uses.
 */

import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {
  callContext,
  extractApiCallSites,
  findUiRawInvokes,
  finiteStrings,
  isMethod,
  isUiPath,
  listProductionFiles,
  loadParser,
  namespace,
  parseSchema,
  relativePosix,
  ROOT,
  sha256,
  unique
} from './api-registry/extractor.mjs';
import {
  checkSupportedMethods,
  extractMethodBody,
  findHotPathManagerReadAwaits,
  findUiAcknowledgedReads,
  isUiAcknowledgedPath,
  validateRegistry
} from './api-registry/checks.mjs';
import {
  buildDiff,
  contextsMarkdown,
  markdown,
  namespaceComment
} from './api-registry/formatters.mjs';

export {
  buildDiff,
  extractApiCallSites,
  extractMethodBody,
  findHotPathManagerReadAwaits,
  findUiAcknowledgedReads,
  findUiRawInvokes,
  finiteStrings,
  isUiAcknowledgedPath,
  listProductionFiles,
  parseSchema,
  validateRegistry
};

const REGISTRY_VERSION = 3;

// Telegram renamed forum operations between the pinned client layers.
const REFERENCE_METHOD_ALIASES = new Map([
  ['channels.createForumTopic', 'messages.createForumTopic'],
  ['channels.deleteTopicHistory', 'messages.deleteTopicHistory'],
  ['channels.editCreator', 'messages.editChatCreator'],
  ['channels.editForumTopic', 'messages.editForumTopic'],
  ['channels.getForumTopics', 'messages.getForumTopics'],
  ['channels.getForumTopicsByID', 'messages.getForumTopicsByID'],
  ['channels.reorderPinnedForumTopics', 'messages.reorderPinnedForumTopics']
]);

function computeExtractorHash() {
  const hash = createHash('sha256');
  const files = [
    join(ROOT, 'scripts', 'api-registry.mjs'),
    join(ROOT, 'scripts', 'api-registry', 'extractor.mjs'),
    join(ROOT, 'scripts', 'api-registry', 'checks.mjs'),
    join(ROOT, 'scripts', 'api-registry', 'formatters.mjs')
  ];
  for(const filePath of files) {
    hash.update(readFileSync(filePath));
  }
  return hash.digest('hex');
}

const EXTRACTOR_HASH = computeExtractorHash();

function contextKey(context) {
  if(!context) return 'runtime:unknown:module scope';
  return [context.kind, context.file, context.class, context.method].join('|');
}

function normalizeContexts(sites) {
  const contexts = new Map();
  for(const site of sites) {
    const context = site.context || callContext(site.path || 'source.js');
    const key = contextKey(context);
    const current = contexts.get(key) || {
      ...context,
      methods: [],
      call_count: 0
    };
    current.methods.push(site.method);
    ++current.call_count;
    contexts.set(key, current);
  }
  return [...contexts.values()]
    .map(context => ({...context, methods: unique(context.methods).sort()}))
    .sort((left, right) => contextKey(left).localeCompare(contextKey(right)));
}

function sourceRecords(root, files) {
  return files.map(path => {
    const content = readFileSync(path);
    return {
      path: relativePosix(root, path),
      content,
      sha256: sha256(content),
      bytes: content.length
    };
  });
}

function normalizeReferenceData(data) {
  const clients = data?.clients || data || {};
  const sources = {};
  const methods = new Map();
  for(const [name, client] of Object.entries(clients)) {
    if(name === 'ugram' || !client || !Array.isArray(client.called_methods)) continue;
    const called = unique(client.called_methods.filter(isMethod)).sort();
    sources[name] = {
      client: name,
      source: 'reference',
      layer: client.api_layer ?? null,
      revision: client.revision || null,
      called_methods: called,
      call_occurrences: Array.isArray(client.call_sites) ? client.call_sites.length : null
    };
    for(const method of called) {
      const current = methods.get(method) || [];
      current.push({
        client: name,
        reference_method: method,
        layer: client.api_layer ?? null,
        revision: client.revision || null,
        call_sites: (client.call_sites || []).filter(site => site.method === method)
      });
      methods.set(method, current);
    }
  }
  return {sources, methods};
}

export function parseExclusions(data) {
  const entries = Array.isArray(data) ? data : data?.methods || [];
  const exclusions = new Map();
  for(const entry of entries) {
    const method = typeof entry === 'string' ? entry : entry?.method;
    if(!isMethod(method)) throw new Error(`invalid excluded method: ${method}`);
    exclusions.set(method, typeof entry === 'string' ? '' : entry.reason || 'explicitly excluded');
  }
  return exclusions;
}

export function buildRegistry({schema, sourceSites, unresolvedSites = [], uiRawInvokes = [], references = {sources: {}, methods: new Map()}, exclusions = new Map(), inputHash = null, sourceFileCount = 0, schemaSource = 'src/scripts/out/schema.json', sourceDescription = 'src/**/* production files; tests excluded'}) {
  const usage = new Map();
  for(const site of sourceSites) {
    if(!site.method) continue;
    const current = usage.get(site.method) || [];
    current.push(site);
    usage.set(site.method, current);
  }
  const unknownMethods = [...usage.keys()].filter(method => !schema.methods.has(method)).sort();
  const unknownExclusions = [...exclusions.keys()].filter(method => !schema.methods.has(method)).sort();
  const records = [];
  for(const entry of schema.methods.values()) {
    const sites = usage.get(entry.method) || [];
    const refs = [
      ...(references.methods.get(entry.method) || []),
      ...[...REFERENCE_METHOD_ALIASES]
        .filter(([, target]) => target === entry.method)
        .flatMap(([alias]) => references.methods.get(alias) || [])
    ];
    const excluded = exclusions.has(entry.method);
    const status = excluded ? 'excluded' : sites.length ? 'used' : 'unused';
    const tags = [status];
    if(sites.some(site => site.tags?.includes('indirect'))) tags.push('indirect');
    if(sites.some(site => site.tags?.includes('dynamic'))) tags.push('dynamic');
    if(sites.some(site => site.tags?.includes('transport'))) tags.push('transport');
    if(status === 'unused' && refs.length) tags.push('reference-gap');
    records.push({
      ...entry,
      layer: schema.layer,
      status,
      tags,
      context_comment: namespaceComment(entry.namespace),
      source_client: 'ugram',
      source_tags: ['ugram'],
      reference_clients: refs.map(ref => ref.client),
      reference_tags: refs.map(ref => ref.client),
      ...(excluded ? {exclusion_reason: exclusions.get(entry.method)} : {}),
      call_count: sites.length,
      call_sites: sites,
      contexts: normalizeContexts(sites),
      owner_files: unique(sites.map(site => site.path)).sort(),
      owner_classes: unique(sites.map(site => site.context?.class).filter(Boolean)).sort(),
      references: refs
    });
  }
  const referenceOnly = [...references.methods.keys()]
    .filter(method => !schema.methods.has(method) &&
      (!REFERENCE_METHOD_ALIASES.has(method) || !schema.methods.has(REFERENCE_METHOD_ALIASES.get(method))))
    .sort();
  for(const method of referenceOnly) {
    const refs = references.methods.get(method) || [];
    records.push({
      method,
      namespace: namespace(method),
      result_type: null,
      id: null,
      layer: null,
      status: 'excluded',
      tags: ['excluded', 'reference-only'],
      source_client: 'reference',
      source_tags: [],
      reference_clients: refs.map(ref => ref.client),
      reference_tags: refs.map(ref => ref.client),
      call_count: 0,
      call_sites: [],
      contexts: [],
      owner_files: [],
      owner_classes: [],
      references: refs
    });
  }
  records.sort((left, right) => left.method.localeCompare(right.method));
  const counts = {
    schema_methods: schema.methods.size,
    used: records.filter(record => record.status === 'used').length,
    unused: records.filter(record => record.status === 'unused').length,
    excluded: records.filter(record => record.status === 'excluded').length,
    indirect: records.filter(record => record.tags.includes('indirect')).length,
    dynamic: records.filter(record => record.tags.includes('dynamic')).length,
    transport: records.filter(record => record.tags.includes('transport')).length,
    reference_gaps: records.filter(record => record.tags.includes('reference-gap')).length,
    reference_only: referenceOnly.length,
    call_occurrences: sourceSites.length
  };
  const namespaceCounts = {};
  for(const record of records) {
    const countsForNamespace = namespaceCounts[record.namespace] || {used: 0, unused: 0, excluded: 0};
    ++countsForNamespace[record.status];
    namespaceCounts[record.namespace] = countsForNamespace;
  }
  const contextBreakdown = {};
  for(const record of records) {
    for(const context of record.contexts) {
      const key = `${context.kind}:${context.file}:${context.class}`;
      const current = contextBreakdown[key] || {
        kind: context.kind,
        file: context.file,
        class: context.class,
        methods: [],
        call_count: 0
      };
      current.methods.push(record.method);
      current.call_count += context.call_count;
      contextBreakdown[key] = current;
    }
  }
  for(const context of Object.values(contextBreakdown)) context.methods = unique(context.methods).sort();
  return {
    version: REGISTRY_VERSION,
    extractor_sha256: EXTRACTOR_HASH,
    schema: {
      client: 'ugram',
      layer: schema.layer,
      method_count: schema.methods.size,
      source: schemaSource
    },
    source: {
      client: 'ugram',
      source: sourceDescription,
      file_count: sourceFileCount,
      call_occurrences: sourceSites.length,
      unresolved_dynamic_call_sites: unresolvedSites,
      raw_ui_invoke_sites: uiRawInvokes
    },
    references: references.sources,
    input_hash: inputHash,
    summary: counts,
    namespace_breakdown: Object.fromEntries(Object.entries(namespaceCounts).sort((left, right) => left[0].localeCompare(right[0]))),
    context_breakdown: Object.fromEntries(Object.entries(contextBreakdown).sort((left, right) => left[0].localeCompare(right[0]))),
    checks: {
      unknown_methods: unknownMethods,
      unknown_exclusions: unknownExclusions,
      ui_raw_invoke_api: uiRawInvokes,
      unresolved_dynamic: unresolvedSites.filter(site => !site.forwarding)
    },
    methods: records
  };
}

function printHelp() {
  process.stdout.write(`Usage: node scripts/api-registry.mjs [options]\n\n` +
    `  --json                 Print the complete registry as JSON\n` +
    `  --markdown             Print the registry as Markdown\n` +
    `  --contexts             Print contexts grouped by owning class/module\n` +
    `  --diff PATH            Compare the current registry with a prior JSON registry\n` +
    `  --check                Validate supported methods, exclusions, and UI raw calls\n` +
    `  --references PATH      Read api-coverage.json or client-extracts.json reference data\n` +
    `  --exclude PATH         Read a JSON array/object of intentionally excluded methods\n` +
    `  --schema PATH          Override src/scripts/out/schema.json\n` +
    `  --source PATH          Override the production source root\n` +
    `  --cache PATH           Override the incremental cache path\n` +
    `  --no-cache             Disable reading and writing the incremental cache\n`);
}

export function parseArgs(argv) {
  const defaultExclusions = join(ROOT, 'scripts', 'api-registry-exclusions.json');
  const options = {
    format: null,
    check: false,
    cache: join(ROOT, 'node_modules', '.cache', 'ugram-api-registry.json'),
    exclude: existsSync(defaultExclusions) ? defaultExclusions : null,
    noCache: false
  };
  for(let i = 0; i < argv.length; ++i) {
    const argument = argv[i];
    if(argument === '--help' || argument === '-h') options.help = true;
    else if(argument === '--json') options.format = 'json';
    else if(argument === '--markdown') options.format = 'markdown';
    else if(argument === '--contexts') options.format = 'contexts';
    else if(argument === '--diff') {
      let value = argv[++i];
      // pnpm forwards its `--` separator to scripts that already own a flag.
      if(value === '--') value = argv[++i];
      if(!value) throw new Error('--diff requires a path');
      options.diff = resolve(ROOT, value);
      options.format = 'diff';
    } else if(argument === '--check') options.check = true;
    else if(argument === '--no-cache') options.noCache = true;
    else if(['--references', '--reference', '--exclude', '--schema', '--source', '--cache'].includes(argument)) {
      const value = argv[++i];
      if(!value) throw new Error(`${argument} requires a path`);
      const optionNames = {
        '--references': 'references',
        '--reference': 'references',
        '--exclude': 'exclude',
        '--schema': 'schema',
        '--source': 'source',
        '--cache': 'cache'
      };
      options[optionNames[argument]] = resolve(ROOT, value);
    } else throw new Error(`unknown argument: ${argument}`);
  }
  return options;
}

function readOptionalJson(path) {
  if(!path) return {value: null, hash: null};
  if(!existsSync(path)) throw new Error(`input not found: ${path}`);
  const content = readFileSync(path);
  return {value: JSON.parse(content), hash: sha256(content)};
}

function fingerprint(schemaContent, sourceInputs, referenceHash, exclusionHash) {
  const hash = createHash('sha256');
  hash.update(`registry-v${REGISTRY_VERSION}\0`);
  hash.update(`extractor\0${EXTRACTOR_HASH}`);
  hash.update(sha256(schemaContent));
  for(const input of sourceInputs) hash.update(`\0${input.path}\0${input.sha256}`);
  hash.update(`\0references\0${referenceHash || ''}`);
  hash.update(`\0exclusions\0${exclusionHash || ''}`);
  return hash.digest('hex');
}

function loadCache(path, inputHash) {
  if(!existsSync(path)) return null;
  try {
    const cache = JSON.parse(readFileSync(path, 'utf8'));
    if(cache.version !== REGISTRY_VERSION || cache.input_hash !== inputHash) return null;
    return cache.registry;
  } catch{
    return null;
  }
}

function saveCache(path, inputHash, registry) {
  mkdirSync(dirname(path), {recursive: true});
  writeFileSync(path, `${JSON.stringify({version: REGISTRY_VERSION, input_hash: inputHash, registry}, null, 2)}\n`);
}

function buildFromDisk(options) {
  const schemaPath = options.schema || join(ROOT, 'src', 'scripts', 'out', 'schema.json');
  const sourceRoot = options.source || join(ROOT, 'src');
  const schemaContent = readFileSync(schemaPath);
  const sourceFiles = listProductionFiles(sourceRoot);
  const sourceInputs = sourceRecords(ROOT, sourceFiles);
  const referencesInput = readOptionalJson(options.references);
  const exclusionsInput = readOptionalJson(options.exclude);
  const inputHash = fingerprint(schemaContent, sourceInputs, referencesInput.hash, exclusionsInput.hash);
  if(!options.noCache) {
    const cached = loadCache(options.cache, inputHash);
    if(cached) return {...cached, cache: {hit: true, path: relativePosix(ROOT, options.cache)}};
  }
  const schema = parseSchema(JSON.parse(schemaContent));
  const references = normalizeReferenceData(referencesInput.value);
  const exclusions = parseExclusions(exclusionsInput.value || []);
  const parser = loadParser(ROOT);
  const sourceSites = [];
  const unresolvedSites = [];
  const uiRawInvokes = [];
  for(const input of sourceInputs) {
    const file = input.path;
    let extracted;
    try {
      extracted = extractApiCallSites(input.content.toString('utf8'), file, parser);
    } catch(error) {
      throw new Error(`${file}: ${error.message}`);
    }
    sourceSites.push(...extracted.sites);
    unresolvedSites.push(...extracted.unresolved);
    if(isUiPath(file)) uiRawInvokes.push(...findUiRawInvokes(input.content.toString('utf8'), file));
  }
  const registry = buildRegistry({
    schema,
    sourceSites,
    unresolvedSites,
    uiRawInvokes: unique(uiRawInvokes.map(site => `${site.path}:${site.line}:${site.call_kind}`)).map(value => {
      const [path, line, call_kind] = value.split(':');
      return {path, line: Number(line), call_kind};
    }),
    references,
    exclusions,
    inputHash,
    sourceFileCount: sourceInputs.length,
    schemaSource: relativePosix(ROOT, schemaPath),
    sourceDescription: `${relativePosix(ROOT, sourceRoot)}/** production files; tests excluded`
  });
  if(!options.noCache) saveCache(options.cache, inputHash, registry);
  return {...registry, cache: {hit: false, path: relativePosix(ROOT, options.cache)}};
}

export function run(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  if(options.help) {
    printHelp();
    return 0;
  }
  const registry = buildFromDisk(options);
  if(options.format === 'diff') {
    const baselineInput = JSON.parse(readFileSync(options.diff));
    const baseline = baselineInput.registry || baselineInput;
    const diff = buildDiff(registry, baseline);
    process.stdout.write(`${JSON.stringify(diff, null, 2)}\n`);
  } else if(options.format === 'markdown') process.stdout.write(markdown(registry));
  else if(options.format === 'contexts') process.stdout.write(contextsMarkdown(registry));
  else if(options.format === 'json') process.stdout.write(`${JSON.stringify(registry, null, 2)}\n`);
  else if(!options.check) process.stdout.write(`${markdown(registry)}\n`);
  const failures = options.check ? validateRegistry(registry) : [];
  if(options.check) {
    failures.push(...checkSupportedMethods(registry));
    const hotPath = findHotPathManagerReadAwaits();
    if(hotPath.length) {
      failures.push(`chat-open manager read awaits: ${hotPath.map(site => `${site.file}:${site.method}`).join(', ')}`);
    }
    const acknowledged = findUiAcknowledgedReads();
    if(acknowledged.length) {
      failures.push(`UI acknowledged reads: ${acknowledged.map(site => site.file).join(', ')}`);
    }
  }
  if(failures.length) {
    for(const failure of failures) process.stderr.write(`api-registry: ${failure}\n`);
    return 1;
  }
  if(options.check) process.stdout.write(`api-registry: OK (layer ${registry.schema.layer}, ${registry.summary.used} used, ${registry.summary.unused} unused, cache ${registry.cache.hit ? 'hit' : 'miss'})\n`);
  return 0;
}

if(process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    process.exitCode = run();
  } catch(error) {
    process.stderr.write(`api-registry: ${error.message}\n`);
    process.exitCode = 1;
  }
}
