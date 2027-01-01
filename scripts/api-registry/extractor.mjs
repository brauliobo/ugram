import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {existsSync, readdirSync} from 'node:fs';
import {basename, dirname, extname, join, relative, resolve, sep} from 'node:path';
import {findGitRoot, readSubmodulePaths} from '../lib/submodules.mjs';

export const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '..', '..');
export const METHOD_RE = /^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)?$/;
export const INVOKE_NAMES = new Set([
  'invokeApi',
  'invokeApiSingle',
  'invokeApiSingleProcess',
  'invokeApiHashable',
  'invokeApiCacheable',
  'invokeApiAfter'
]);
export const OBJECT_INVOKE_NAMES = new Set(['invokeApiSingleProcess', 'invokeApiHashable']);
const SOURCE_EXTENSIONS = new Set(['.cjs', '.js', '.jsb', '.jsx', '.mjs', '.ts', '.tsx', '.vue']);
export const UI_PREFIXES = ['src/components/', 'src/pages/'];
const FORWARDING_FILES = new Set([
  'src/lib/apiManagerProxy.js',
  'src/lib/appManagers/apiManager.js',
  'src/lib/appManagers/apiManagerMethods.js',
  'src/lib/getProxiedManagers.js'
]);
const TRANSPORT_CALL_FILES = new Set(['src/lib/mtproto/networker.js']);

export function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function unique(values) {
  return [...new Set(values)];
}

export function namespace(method) {
  return method.includes('.') ? method.split('.', 1)[0] : '(root)';
}

export function isMethod(value) {
  return typeof value === 'string' && METHOD_RE.test(value);
}

function lineAt(source, offset) {
  let line = 1;
  for(let i = 0; i < offset; ++i) {
    if(source.charCodeAt(i) === 10) ++line;
  }
  return line;
}

export function relativePosix(root, path) {
  return relative(root, path).split(sep).join('/');
}

export function isUiPath(path) {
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

export function listProductionFiles(sourceRoot = join(ROOT, 'src'), root = findGitRoot(sourceRoot)) {
  const submodulePaths = readSubmodulePaths(root);
  const files = [];
  const visit = directory => {
    for(const entry of readdirSync(directory, {withFileTypes: true})) {
      const path = join(directory, entry.name);
      if(entry.isDirectory()) {
        if(entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
        if(submodulePaths.has(relativePosix(root, path))) continue;
        visit(path);
      } else if(isProductionFile(relative(root, path))) {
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

export function loadParser(root = ROOT) {
  const require = createRequire(import.meta.url);
  try {
    return require('@babel/parser');
  } catch{}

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
    } catch{}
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

export function parseSource(source, filePath, parser) {
  return parser.parse(source, {
    sourceType: 'unambiguous',
    allowAwaitOutsideFunction: true,
    allowReturnOutsideFunction: true,
    errorRecovery: false,
    plugins: parserPlugins(filePath)
  });
}

export function walk(node, visit, ancestors = []) {
  if(!node || typeof node !== 'object') return;
  if(node.type) visit(node, ancestors);
  const nextAncestors = node.type ? [...ancestors, node] : ancestors;
  for(const [key, value] of Object.entries(node)) {
    if(key === 'loc' || key === 'start' || key === 'end' || key === 'tokens' || key === 'comments' || key === 'errors') continue;
    if(Array.isArray(value)) {
      for(const child of value) walk(child, visit, nextAncestors);
    } else if(value && typeof value === 'object') walk(value, visit, nextAncestors);
  }
}

export function memberName(callee) {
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

export function callContext(file, ancestors = []) {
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
    } else if(!transport) {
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
    } else if(character === ',' && depth === 0) return source.slice(openIndex + 1, i).trim();
  }
  return source.slice(openIndex + 1).trim();
}

function maskSource(source, {maskStrings = false} = {}) {
  const output = [...source];
  let state = 'code';
  let quote;
  for(let i = 0; i < source.length; ++i) {
    const character = source[i];
    if(state === 'line') {
      if(character === '\n') state = 'code';
      else output[i] = ' ';
    } else if(state === 'block') {
      if(character === '*' && source[i + 1] === '/') {
        output[i] = output[i + 1] = ' ';
        ++i;
        state = 'code';
      } else if(character !== '\n') output[i] = ' ';
    } else if(state === 'string') {
      if(maskStrings) {
        if(character === '\n') state = 'code';
        else output[i] = ' ';
      }
      if(character === '\\') {
        if(maskStrings && i + 1 < source.length && source[i + 1] !== '\n') output[i + 1] = ' ';
        ++i;
      } else if(character === quote) {
        state = 'code';
        quote = undefined;
      }
    } else if(character === '/' && source[i + 1] === '/') {
      output[i] = output[i + 1] = ' ';
      ++i;
      state = 'line';
    } else if(character === '/' && source[i + 1] === '*') {
      output[i] = output[i + 1] = ' ';
      ++i;
      state = 'block';
    } else if(character === '\'' || character === '"' || character === '`') {
      if(maskStrings) output[i] = ' ';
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
  const code = maskSource(source, {maskStrings: false});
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
    } else unresolved.push({path: file, line, call_kind: name, argument_type: 'text', forwarding: FORWARDING_FILES.has(file), dynamic: true});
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
  const code = maskSource(source, {maskStrings: true});
  const regex = /\b(invokeApi|invokeApiSingle|invokeApiSingleProcess|invokeApiHashable|invokeApiCacheable|invokeApiAfter)\s*\(/g;
  for(const match of code.matchAll(regex)) sites.push({path: file, line: lineAt(source, match.index), call_kind: match[1]});
  return sites;
}
