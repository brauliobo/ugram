import {readFileSync} from 'node:fs';
import {join} from 'node:path';

/** Schema names that UI code also uses for something of our own, where it does and why. */
export const OWN_FIELD_NAMES = Object.freeze([{
  path:   'src/ugram/storage/',
  names:  ['folder_id', 'peer_id', 'topic_id'],
  reason: 'columns of the local cache tables, which the app defines and indexes'
}]);

/** Counted by `ui_tl_field_access` already. */
const COUNTED_ELSEWHERE = new Set(['access_hash', 'file_reference']);

const cache = new Map();

function loadSchemaNames(root) {
  let names = cache.get(root);
  if(names) return names;
  const {API, MTProto} = JSON.parse(readFileSync(join(root, 'src/scripts/out/schema.json'), 'utf8'));
  names = new Set();
  for(const {constructors, methods} of [API, MTProto]) {
    for(const {params} of [...constructors, ...methods]) {
      for(const {name} of params) {
        if(name.includes('_') && !COUNTED_ELSEWHERE.has(name)) names.add(name);
      }
    }
  }
  cache.set(root, names);
  return names;
}

/** The names that mean a Telegram field in `file`. */
export function loadTlFieldNames(root, file) {
  const names = loadSchemaNames(root);
  const own = OWN_FIELD_NAMES.filter((entry) => file.startsWith(entry.path)).flatMap((entry) => entry.names);
  return own.length ? new Set([...names].filter((name) => !own.includes(name))) : names;
}

const isMember = (node) => node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression';
const isCall = (node) => node.type === 'CallExpression' || node.type === 'OptionalCallExpression';
const isFunction = (node) => /Function|Method/.test(node.type);

function keyName(node) {
  if(node.type === 'Identifier' && !node.computedKey) return node.name;
  if(node.type === 'StringLiteral') return node.value;
}

const propertyName = (node, key) => (node.computed && key.type !== 'StringLiteral' ? undefined : keyName(key));

/** The identifier a member or call chain starts from: `backend` in `backend.for(ref).messages.send`. */
function chainRoot(node) {
  while(node && (isMember(node) || isCall(node))) node = isCall(node) ? node.callee : node.object;
  return node?.type === 'Identifier' ? node.name : undefined;
}

/** Keys of the object literals written into a call's arguments. Callbacks are not arguments of the call. */
function argumentKeys(node, names, found) {
  if(!node || typeof node.type !== 'string' || isFunction(node)) return;
  if(node.type === 'ObjectProperty') {
    const name = propertyName(node, node.key);
    if(names.has(name)) found.push({node, name});
  }
  for(const [key, value] of Object.entries(node)) {
    if(key === 'loc') continue;
    for(const child of Array.isArray(value) ? value : [value]) argumentKeys(child, names, found);
  }
}

/**
 * Visitor for one script. Reports member reads and writes, `'name' in`, destructuring, and object keys
 * passed to `backend` calls, also through a variable holding a model domain.
 */
export function createFieldNameVisitor(names, report) {
  const roots = new Set(['backend']);
  return (node, ancestors) => {
    if(node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && node.init &&
      isMember(node.init) && chainRoot(node.init) === 'backend') {
      roots.add(node.id.name);
    }
    if(isMember(node)) {
      const name = propertyName(node, node.property);
      if(!names.has(name)) return;
      const parent = ancestors[ancestors.length - 1];
      const isWrite = parent?.type === 'AssignmentExpression' && parent.left === node;
      report(node, isWrite ? `.${name} =` : `.${name}`);
    } else if(node.type === 'BinaryExpression' && node.operator === 'in' && names.has(node.left.value)) {
      report(node, `'${node.left.value}' in`);
    } else if(node.type === 'ObjectPattern') {
      for(const property of node.properties) {
        const name = property.type === 'ObjectProperty' && propertyName(property, property.key);
        if(names.has(name)) report(property, `{${name}}`);
      }
    } else if(isCall(node) && roots.has(chainRoot(node.callee))) {
      const found = [];
      for(const argument of node.arguments) argumentKeys(argument, names, found);
      for(const {node: property, name} of found) report(property, `${name}: passed to the backend`);
    }
  };
}

const TEMPLATE_MEMBER = /(?<=[A-Za-z0-9_$)\]])\??\.([a-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+)(?![A-Za-z0-9_$])/g;
const TEMPLATE_KEY = /[{,]\s*([a-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+)\s*:/g;

/** A template line: member reads, and object keys on a line that calls the backend. */
export function templateFieldNames(line, names) {
  const matches = [...line.matchAll(TEMPLATE_MEMBER)];
  if(line.includes('backend.')) matches.push(...line.matchAll(TEMPLATE_KEY));
  return matches.map((match) => match[1]).filter((name) => names.has(name));
}
