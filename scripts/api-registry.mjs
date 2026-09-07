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
import {createRequire} from 'node:module';
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {basename, dirname, extname, join, relative, resolve, sep} from 'node:path';
import {pathToFileURL} from 'node:url';

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '..');
const REGISTRY_VERSION = 3;
const METHOD_RE = /^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)?$/;
const INVOKE_NAMES = new Set([
  'invokeApi',
  'invokeApiSingle',
  'invokeApiSingleProcess',
  'invokeApiHashable',
  'invokeApiCacheable',
  'invokeApiAfter'
]);
const OBJECT_INVOKE_NAMES = new Set(['invokeApiSingleProcess', 'invokeApiHashable']);
const SOURCE_EXTENSIONS = new Set(['.cjs', '.js', '.jsb', '.jsx', '.mjs', '.ts', '.tsx', '.vue']);
const UI_PREFIXES = ['src/components/', 'src/pages/'];
const FORWARDING_FILES = new Set([
  'src/lib/apiManagerProxy.js',
  'src/lib/appManagers/apiManager.js',
  'src/lib/appManagers/apiManagerMethods.js',
  'src/lib/getProxiedManagers.js'
]);
const TRANSPORT_CALL_FILES = new Set(['src/lib/mtproto/networker.js']);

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

const NAMESPACE_COMMENTS = {
  account: 'Account, session, security and profile lifecycle',
  auth: 'Authorization, login and signup lifecycle',
  bots: 'Bot ownership, recommendations and mini-app surfaces',
  channels: 'Channel, community and forum administration',
  contacts: 'Contacts, privacy, presence and suggestions',
  dialogs: 'Dialog folders, pins, drafts and unread state',
  document: 'Document and media metadata operations',
  ephemeral: 'Ephemeral and welcome-message lifecycle',
  fragment: 'Collectible username and identity resolution',
  help: 'Service support, deep links and app configuration',
  langpack: 'Language catalog and localization selection',
  messages: 'Messaging, search, media and forum operations',
  payments: 'Invoices, gifts, Stars and monetization',
  phone: 'Private and group call transport and controls',
  photos: 'Profile and chat photo operations',
  polls: 'Poll creation, answers and statistics',
  premium: 'Premium entitlement and promotional state',
  stickers: 'Sticker, emoji and reaction catalogs',
  stories: 'Story publishing, privacy, viewers and albums',
  updates: 'Server update synchronization',
  upload: 'File and media upload transport',
  users: 'User profile and saved-content operations'
};

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

const EXTRACTOR_HASH = sha256(readFileSync(new URL(import.meta.url)));

function unique(values) {
  return [...new Set(values)];
}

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

function namespace(method) {
  return method.includes('.') ? method.split('.', 1)[0] : '(root)';
}

function namespaceComment(value) {
  return NAMESPACE_COMMENTS[value] || (value === '(root)' ? 'Root-level protocol operation' : `${value} API operations`);
}

function isMethod(value) {
  return typeof value === 'string' && METHOD_RE.test(value);
}

function lineAt(source, offset) {
  let line = 1;
  for(let i = 0; i < offset; ++i) {
    if(source.charCodeAt(i) === 10) ++line;
  }
  return line;
}

function relativePosix(root, path) {
  return relative(root, path).split(sep).join('/');
}

function isUiPath(path) {
  return UI_PREFIXES.some(prefix => path.startsWith(prefix));
}

function isProductionFile(path) {
  const normalized = path.split(sep).join('/');
  const extension = extname(path).toLowerCase();
  const file = basename(path);
  if(!SOURCE_EXTENSIONS.has(extension)) return false;
  if(path.endsWith('.d.ts')) return false;
  if(normalized.startsWith('src/tests/')) return false;
  if(/(?:^|\/)[^/]+\.(?:test|spec)\.[^.]+$/.test(normalized)) return false;
  return file !== 'vite-env.d.ts';
}

export function listProductionFiles(sourceRoot = join(ROOT, 'src')) {
  const files = [];
  const visit = directory => {
    for(const entry of readdirSync(directory, {withFileTypes: true})) {
      const path = join(directory, entry.name);
      if(entry.isDirectory()) {
        if(entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
        visit(path);
      }
      else if(isProductionFile(relative(ROOT, path))) {
        files.push(path);
      }
    }
  };
  visit(resolve(sourceRoot));
  return files.sort();
}

export function parseSchema(schema) {
  const methods = schema?.API?.methods;
  if(!Array.isArray(methods)) throw new Error('schema.API.methods must be an array');
  const byName = new Map();
  for(const entry of methods) {
    if(!isMethod(entry?.method)) throw new Error(`invalid schema method: ${entry?.method}`);
    if(byName.has(entry.method)) throw new Error(`duplicate schema method: ${entry.method}`);
    byName.set(entry.method, {
      method: entry.method,
      namespace: namespace(entry.method),
      result_type: entry.type || null,
      id: entry.id
    });
  }
  if(!Number.isInteger(schema.layer)) throw new Error(`invalid schema layer: ${schema.layer}`);
  return {layer: schema.layer, methods: byName};
}

function loadParser(root = ROOT) {
  const require = createRequire(import.meta.url);
  try {
    return require('@babel/parser');
  }
  catch{}

  const pnpm = join(root, 'node_modules', '.pnpm');
  if(!existsSync(pnpm)) return null;
  const candidates = readdirSync(pnpm)
    .filter(entry => entry.startsWith('@babel+parser@'))
    .sort()
    .reverse();
  for(const entry of candidates) {
    const path = join(pnpm, entry, 'node_modules', '@babel', 'parser');
    try {
      return require(path);
    }
    catch{}
  }
  return null;
}

function parserPlugins(filePath) {
  const plugins = [
    'jsx',
    'importAttributes',
    'decorators-legacy',
    'classProperties',
    'objectRestSpread',
    'optionalChaining',
    'topLevelAwait'
  ];
  if(/\.tsx?$/.test(filePath)) plugins.push('typescript');
  return plugins;
}

function parseSource(source, filePath, parser) {
  return parser.parse(source, {
    sourceType: 'unambiguous',
    allowAwaitOutsideFunction: true,
    allowReturnOutsideFunction: true,
    errorRecovery: false,
    plugins: parserPlugins(filePath)
  });
}

function walk(node, visit, ancestors = []) {
  if(!node || typeof node !== 'object') return;
  if(node.type) visit(node, ancestors);
  const nextAncestors = node.type ? [...ancestors, node] : ancestors;
  for(const [key, value] of Object.entries(node)) {
    if(key === 'loc' || key === 'start' || key === 'end' || key === 'tokens' || key === 'comments' || key === 'errors') continue;
    if(Array.isArray(value)) {
      for(const child of value) walk(child, visit, nextAncestors);
    }
    else if(value && typeof value === 'object') walk(value, visit, nextAncestors);
  }
}

function memberName(callee) {
  if(callee?.type !== 'MemberExpression' && callee?.type !== 'OptionalMemberExpression') return null;
  const property = callee.property;
  if(!callee.computed && property?.type === 'Identifier') return property.name;
  if(callee.computed && (property?.type === 'StringLiteral' || property?.type === 'Literal')) return property.value;
  return null;
}

function objectProperty(object, wanted) {
  if(object?.type !== 'ObjectExpression') return null;
  for(const property of object.properties) {
    if(property.type !== 'ObjectProperty') continue;
    const key = property.key;
    const name = key?.type === 'Identifier' && !property.computed ? key.name : key?.value;
    if(name === wanted) return property.value;
  }
  return null;
}

function functionNode(node) {
  return node?.type === 'FunctionDeclaration' || node?.type === 'FunctionExpression' ||
    node?.type === 'ArrowFunctionExpression' || node?.type === 'ObjectMethod' ||
    node?.type === 'ClassMethod' || node?.type === 'ClassPrivateMethod';
}

function functionName(node) {
  return node?.id?.name || node?.key?.name || (node?.key?.type === 'StringLiteral' ? node.key.value : null);
}

function className(node) {
  if(!node) return null;
  if(node.id?.name) return node.id.name;
  if(node.superClass?.type === 'Identifier') return `${node.superClass.name} (anonymous)`;
  return 'anonymous class';
}

function contextKind(file) {
  if(file.startsWith('src/lib/appManagers/')) return 'manager';
  if(file.startsWith('src/lib/mainWorker/')) return 'worker';
  if(file.startsWith('src/components/') || file.startsWith('src/pages/')) return 'ui';
  if(file.startsWith('src/helpers/') || file.startsWith('src/hooks/')) return 'helper';
  return 'runtime';
}

function callContext(file, ancestors = []) {
  const classes = ancestors.filter(node => node.type === 'ClassDeclaration' || node.type === 'ClassExpression');
  const functions = ancestors.filter(functionNode);
  const classNode = classes.at(-1);
  const functionNodeValue = functions.at(-1);
  const owner = className(classNode) || basename(file).replace(/\.[^.]+$/, '');
  const method = functionName(functionNodeValue) || 'module scope';
  return {
    kind: contextKind(file),
    file,
    class: owner,
    method
  };
}

function parameterName(node) {
  if(node?.type === 'Identifier') return node.name;
  if(node?.type === 'AssignmentPattern') return parameterName(node.left);
  return null;
}

function combineTemplate(parts, values) {
  let result = [''];
  for(let i = 0; i < parts.length; ++i) {
    result = result.map(value => value + parts[i]);
    if(i < values.length) {
      const next = [];
      for(const prefix of result) for(const value of values[i]) next.push(prefix + value);
      result = next;
    }
  }
  return result;
}

/** Return finite string values while preserving the old audit's branch rules. */
export function finiteStrings(node, bindings = new Map(), seen = new Set()) {
  if(!node) return [];
  if(node.type === 'StringLiteral' || node.type === 'Literal' || node.type === 'DirectiveLiteral') return [node.value];
  if(node.type === 'TemplateLiteral') {
    if(!node.expressions.length) return [node.quasis.map(part => part.value.cooked ?? part.value.raw).join('')];
    const values = [];
    for(const expression of node.expressions) {
      const resolved = finiteStrings(expression, bindings, seen);
      if(!resolved.length) return [];
      values.push(resolved);
    }
    return combineTemplate(node.quasis.map(part => part.value.cooked ?? part.value.raw), values);
  }
  if(node.type === 'ConditionalExpression' || node.type === 'LogicalExpression') {
    return unique([
      ...finiteStrings(node.consequent || node.left, bindings, seen),
      ...finiteStrings(node.alternate || node.right, bindings, seen)
    ]);
  }
  if(node.type === 'ParenthesizedExpression' || node.type === 'TSAsExpression' || node.type === 'TSTypeAssertion' || node.type === 'TypeCastExpression') {
    return finiteStrings(node.expression, bindings, seen);
  }
  if(node.type === 'AssignmentExpression') return finiteStrings(node.right, bindings, seen);
  if(node.type === 'SequenceExpression') return finiteStrings(node.expressions.at(-1), bindings, seen);
  if(node.type === 'Identifier' && bindings.has(node.name) && !seen.has(node.name)) {
    const nextSeen = new Set(seen);
    nextSeen.add(node.name);
    return finiteStrings({type: 'BindingValues', values: bindings.get(node.name)}, bindings, nextSeen);
  }
  if(node.type === 'BindingValues') return node.values;
  return [];
}

function isStaticString(node) {
  return node?.type === 'StringLiteral' || node?.type === 'Literal' ||
    (node?.type === 'TemplateLiteral' && node.expressions.length === 0);
}

function collectScopeContext(root) {
  const rootScope = {node: root, params: [], bindings: new Map(), assignments: []};
  const scopes = [rootScope];
  const assignments = new Map();
  assignments.set(root, rootScope);
  const calls = [];
  walk(root, (node, ancestors) => {
    if(functionNode(node)) {
      const scope = {node, params: node.params || [], bindings: new Map(), assignments: []};
      scopes.push(scope);
      assignments.set(node, scope);
    }
    const scopeNode = [...ancestors].reverse().find(functionNode);
    const scope = (scopeNode && assignments.get(scopeNode)) || rootScope;
    if(node.type === 'VariableDeclarator' || node.type === 'AssignmentExpression') {
      scope?.assignments.push(node);
    }
    if(node.type === 'CallExpression' || node.type === 'OptionalCallExpression') calls.push(node);
  });

  // Resolve call-site literals for class/function parameters in one AST pass.
  for(const scope of scopes) {
    const name = functionName(scope.node);
    if(name) {
      for(let index = 0; index < scope.params.length; ++index) {
        const parameter = parameterName(scope.params[index]);
        if(!parameter) continue;
        const values = [];
        for(const call of calls) {
          const called = memberName(call.callee) || (call.callee?.type === 'Identifier' ? call.callee.name : null);
          if(called === name) values.push(...finiteStrings(call.arguments[index]));
        }
        if(values.length) scope.bindings.set(parameter, unique(values));
      }
    }
    for(let pass = 0; pass < 3; ++pass) {
      for(const assignment of scope.assignments) {
        const identifier = assignment.type === 'VariableDeclarator' ? assignment.id : assignment.left;
        const value = assignment.type === 'VariableDeclarator' ? assignment.init : assignment.right;
        if(identifier?.type !== 'Identifier') continue;
        const values = finiteStrings(value, scope.bindings);
        if(values.length) scope.bindings.set(identifier.name, unique([...(scope.bindings.get(identifier.name) || []), ...values]));
      }
    }
  }
  return scopes;
}

function findBindings(node, scopes) {
  const containing = scopes.filter(scope => scope.node.start <= node.start && scope.node.end >= node.end)
    .sort((left, right) => (right.node.end - right.node.start) - (left.node.end - left.node.start));
  const bindings = new Map();
  for(const scope of containing) {
    for(const [name, values] of scope.bindings) bindings.set(name, unique([...(bindings.get(name) || []), ...values]));
  }
  return bindings;
}

function makeCallSite({method, file, line, name, argument, methods, isObject, unresolved, forwarding, context, transport}) {
  const dynamic = !isStaticString(argument);
  const tags = ['used'];
  if(isObject || (argument?.type === 'Identifier' && methods.length) || forwarding) tags.push('indirect');
  if(dynamic) tags.push('dynamic');
  if(transport) tags.push('transport');
  return {
    method,
    path: file,
    line,
    call_kind: name,
    tags: unique(tags),
    context,
    ...(unresolved ? {unresolved: true} : {})
  };
}

function extractFromAst(source, file, ast) {
  const scopes = collectScopeContext(ast);

  const sites = [];
  const unresolved = [];
  walk(ast, (node, ancestors) => {
    if(node.type !== 'CallExpression' && node.type !== 'OptionalCallExpression') return;
    const name = memberName(node.callee);
    const aliased = name === null && file === 'src/lib/appManagers/appMessagesManager.js' &&
      node.callee?.type === 'Identifier' && node.callee.name === 'func';
    const transport = TRANSPORT_CALL_FILES.has(file) && name === 'wrapApiCall';
    if(!INVOKE_NAMES.has(name) && !aliased && !transport) return;
    const isObject = OBJECT_INVOKE_NAMES.has(name);
    const firstArgument = node.arguments[0];
    const argument = isObject ? objectProperty(firstArgument, 'method') : firstArgument;
    const bindings = findBindings(node, scopes);
    const methods = unique(finiteStrings(argument, bindings).filter(isMethod));
    const resolvedMethods = transport && !isStaticString(argument) ? [] : methods;
    const forwarding = FORWARDING_FILES.has(file);
    const line = node.loc?.start?.line || lineAt(source, node.start || 0);
    if(resolvedMethods.length) {
      for(const method of resolvedMethods) sites.push(makeCallSite({
        method,
        file,
        line,
        name: aliased ? 'aliased:getSearchCounters' : name,
        argument,
        methods: resolvedMethods,
        isObject,
        forwarding,
        context: callContext(file, ancestors),
        transport
      }));
    }
    else if(!transport) {
      unresolved.push({
        path: file,
        line,
        call_kind: aliased ? 'aliased:getSearchCounters' : name,
        argument_type: argument?.type || null,
        forwarding,
        dynamic: true
      });
    }
  });
  return {sites, unresolved};
}

function scanCallArgument(source, openIndex) {
  let depth = 0;
  let quote = null;
  let escaped = false;
  for(let i = openIndex + 1; i < source.length; ++i) {
    const character = source[i];
    if(quote) {
      if(escaped) escaped = false;
      else if(character === '\\') escaped = true;
      else if(character === quote) quote = null;
      continue;
    }
    if(character === '\'' || character === '"' || character === '`') {
      quote = character;
      continue;
    }
    if(character === '(' || character === '[' || character === '{') ++depth;
    else if(character === ')' || character === ']' || character === '}') {
      if(character === ')' && depth === 0) return source.slice(openIndex + 1, i).trim();
      --depth;
    }
    else if(character === ',' && depth === 0) return source.slice(openIndex + 1, i).trim();
  }
  return source.slice(openIndex + 1).trim();
}

function maskComments(source) {
  const output = [...source];
  let state = 'code';
  let quote;
  for(let i = 0; i < source.length; ++i) {
    const character = source[i];
    if(state === 'line') {
      if(character === '\n') state = 'code';
      else output[i] = ' ';
    }
    else if(state === 'block') {
      if(character === '*' && source[i + 1] === '/') {
        output[i] = output[i + 1] = ' ';
        ++i;
        state = 'code';
      }
      else if(character !== '\n') output[i] = ' ';
    }
    else if(state === 'string') {
      if(character === '\\') ++i;
      else if(character === quote) {
        state = 'code';
        quote = undefined;
      }
    }
    else if(character === '/' && source[i + 1] === '/') {
      output[i] = output[i + 1] = ' ';
      ++i;
      state = 'line';
    }
    else if(character === '/' && source[i + 1] === '*') {
      output[i] = output[i + 1] = ' ';
      ++i;
      state = 'block';
    }
    else if(character === '\'' || character === '"' || character === '`') {
      state = 'string';
      quote = character;
    }
  }
  return output.join('');
}

function maskCommentsAndStrings(source) {
  const output = [...source];
  let state = 'code';
  let quote;
  for(let i = 0; i < source.length; ++i) {
    const character = source[i];
    if(state === 'line') {
      if(character === '\n') state = 'code';
      else output[i] = ' ';
    }
    else if(state === 'block') {
      if(character === '*' && source[i + 1] === '/') {
        output[i] = output[i + 1] = ' ';
        ++i;
        state = 'code';
      }
      else if(character !== '\n') output[i] = ' ';
    }
    else if(state === 'string') {
      if(character === '\n') state = 'code';
      else output[i] = ' ';
      if(character === '\\') {
        if(i + 1 < source.length && source[i + 1] !== '\n') output[i + 1] = ' ';
        ++i;
      }
      else if(character === quote) {
        state = 'code';
        quote = undefined;
      }
    }
    else if(character === '/' && source[i + 1] === '/') {
      output[i] = output[i + 1] = ' ';
      ++i;
      state = 'line';
    }
    else if(character === '/' && source[i + 1] === '*') {
      output[i] = output[i + 1] = ' ';
      ++i;
      state = 'block';
    }
    else if(character === '\'' || character === '"' || character === '`') {
      output[i] = ' ';
      state = 'string';
      quote = character;
    }
  }
  return output.join('');
}

function sourceStringValues(expression) {
  const values = [];
  const regex = /(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;
  for(const match of expression.matchAll(regex)) {
    if(match[2].includes('${')) continue;
    const value = match[2].replace(/\\(['"`\\])/g, '$1');
    if(isMethod(value)) values.push(value);
  }
  return unique(values);
}

function extractFallback(source, file) {
  const code = maskComments(source);
  const sites = [];
  const unresolved = [];
  const regex = /\b(invokeApi|invokeApiSingle|invokeApiSingleProcess|invokeApiHashable|invokeApiCacheable|invokeApiAfter)\s*\(/g;
  for(const match of code.matchAll(regex)) {
    const name = match[1];
    const expression = scanCallArgument(code, match.index + match[0].length - 1);
    const object = OBJECT_INVOKE_NAMES.has(name);
    const methodExpression = object ? expression.match(/\bmethod\s*:\s*([^,}\n]+)/)?.[1] || '' : expression;
    const methods = sourceStringValues(methodExpression);
    const line = lineAt(source, match.index);
    if(methods.length) {
      for(const method of methods) sites.push({
        method,
        path: file,
        line,
        call_kind: name,
        tags: unique(['used', ...(object ? ['indirect'] : []), ...(methods.length > 1 ? ['dynamic'] : [])]),
        context: callContext(file)
      });
    }
    else unresolved.push({path: file, line, call_kind: name, argument_type: 'text', forwarding: FORWARDING_FILES.has(file), dynamic: true});
  }
  return {sites, unresolved};
}

export function extractApiCallSites(source, file = 'source.js', parser = loadParser(ROOT)) {
  if(parser && !file.endsWith('.vue')) {
    const ast = parseSource(source, file, parser);
    return extractFromAst(source, file, ast);
  }
  return extractFallback(source, file);
}

export function findUiRawInvokes(source, file) {
  if(!isUiPath(file)) return [];
  const sites = [];
  const code = maskCommentsAndStrings(source);
  const regex = /\b(invokeApi|invokeApiSingle|invokeApiSingleProcess|invokeApiHashable|invokeApiCacheable|invokeApiAfter)\s*\(/g;
  for(const match of code.matchAll(regex)) sites.push({path: file, line: lineAt(source, match.index), call_kind: match[1]});
  return sites;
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

function markdown(registry) {
  const lines = [
    '# Ugram API registry',
    '',
    `Schema layer **${registry.schema.layer}** · ${registry.summary.schema_methods} methods · ${registry.summary.call_occurrences} production call occurrences`,
    '',
    `Used **${registry.summary.used}** · unused **${registry.summary.unused}** · excluded **${registry.summary.excluded}** · indirect **${registry.summary.indirect}** · dynamic **${registry.summary.dynamic}** · transport **${registry.summary.transport}** · reference gaps **${registry.summary.reference_gaps}**`,
    '',
    '| Method | Layer | Status | Tags | Ugram calls | References |',
    '| --- | ---: | --- | --- | ---: | --- |'
  ];
  for(const record of registry.methods) {
    lines.push(`| \`${record.method}\` | ${record.layer ?? '—'} | ${record.status} | ${record.tags.join(', ')} | ${record.call_count} | ${record.reference_tags.join(', ') || '—'} |`);
  }
  lines.push('', '## Check diagnostics', '');
  const checks = registry.checks;
  lines.push(`- Unknown methods: ${checks.unknown_methods.length}`);
  lines.push(`- Unknown exclusions: ${checks.unknown_exclusions.length}`);
  lines.push(`- UI raw invokeApi calls: ${checks.ui_raw_invoke_api.length}`);
  lines.push(`- Unresolved non-forwarding dynamic calls: ${checks.unresolved_dynamic.length}`);
  return `${lines.join('\n')}\n`;
}

function contextsMarkdown(registry) {
  const lines = [
    '# Ugram API contexts',
    '',
    `Schema layer **${registry.schema.layer}** · ${Object.keys(registry.context_breakdown).length} owning contexts`,
    '',
    'Each row is an owning class/module derived from production callsites. Methods retain the `used`, `unused`, `excluded`, `indirect`, `dynamic`, `transport`, and `reference-gap` tags in the JSON registry.',
    '',
    '| Context | Kind | Calls | Methods |',
    '| --- | --- | ---: | --- |'
  ];
  for(const context of Object.values(registry.context_breakdown)) {
    lines.push(`| \`${context.file} :: ${context.class}\` | ${context.kind} | ${context.call_count} | ${context.methods.map(method => `\`${method}\``).join(', ')} |`);
  }
  lines.push('', '## Namespace comments', '', '| Namespace | Comment |', '| --- | --- |');
  const namespaces = [...new Set(registry.methods.map(record => record.namespace))].sort();
  for(const value of namespaces) lines.push(`| \`${value}\` | ${namespaceComment(value)} |`);
  return `${lines.join('\n')}\n`;
}

export function buildDiff(registry, baseline) {
  const previous = new Map((baseline?.methods || []).map(record => [record.method, record]));
  const current = new Map(registry.methods.map(record => [record.method, record]));
  const added = [...current.keys()].filter(method => !previous.has(method)).sort();
  const removed = [...previous.keys()].filter(method => !current.has(method)).sort();
  const statusChanged = [];
  const tagChanged = [];
  for(const method of [...current.keys()].filter(value => previous.has(value)).sort()) {
    const next = current.get(method);
    const old = previous.get(method);
    if(next.status !== old.status) statusChanged.push({method, from: old.status, to: next.status});
    if(JSON.stringify(next.tags) !== JSON.stringify(old.tags)) tagChanged.push({method, from: old.tags || [], to: next.tags || []});
  }
  return {
    from_layer: baseline?.schema?.layer ?? null,
    to_layer: registry.schema.layer,
    from_input_hash: baseline?.input_hash || null,
    to_input_hash: registry.input_hash,
    added,
    removed,
    status_changed: statusChanged,
    tag_changed: tagChanged
  };
}

function printHelp() {
  process.stdout.write(`Usage: node scripts/api-registry.mjs [options]\n\n` +
    `  --json                 Print the complete registry as JSON\n` +
    `  --markdown             Print the registry as Markdown\n` +
    `  --contexts             Print contexts grouped by owning class/module\n` +
    `  --diff PATH            Compare the current registry with a prior JSON registry\n` +
    `  --check                Validate unknown methods, exclusions, and UI raw calls\n` +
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
    }
    else if(argument === '--check') options.check = true;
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
    }
    else throw new Error(`unknown argument: ${argument}`);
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
  }
  catch{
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
    }
    catch(error) {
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
  }
  else if(options.format === 'markdown') process.stdout.write(markdown(registry));
  else if(options.format === 'contexts') process.stdout.write(contextsMarkdown(registry));
  else if(options.format === 'json') process.stdout.write(`${JSON.stringify(registry, null, 2)}\n`);
  else if(!options.check) process.stdout.write(`${markdown(registry)}\n`);
  const failures = options.check ? validateRegistry(registry) : [];
  if(options.check) {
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
  }
  catch(error) {
    process.stderr.write(`api-registry: ${error.message}\n`);
    process.exitCode = 1;
  }
}
