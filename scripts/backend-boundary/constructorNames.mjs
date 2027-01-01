import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const cache = new Map();

/** Predicates with uppercase, dot, or underscore (excluding ambiguous lowercase English words like error/true/user/chat). */
export function loadTlConstructorNames(root) {
  let names = cache.get(root);
  if(names) return names;
  const {API, MTProto} = JSON.parse(readFileSync(join(root, 'src/scripts/out/schema.json'), 'utf8'));
  names = new Set();
  for(const section of [API, MTProto]) {
    for(const {predicate} of section.constructors || []) {
      if(predicate && /[A-Z._]/.test(predicate)) {
        names.add(predicate);
      }
    }
  }
  cache.set(root, names);
  return names;
}

function isUnderscoreMember(node) {
  return (node?.type === 'MemberExpression' || node?.type === 'OptionalMemberExpression') &&
    !node.computed &&
    node.property?.type === 'Identifier' &&
    node.property.name === '_';
}

function getPropKeyName(prop) {
  if(!prop || (prop.type !== 'ObjectProperty' && prop.type !== 'Property')) return null;
  if(!prop.computed && prop.key?.type === 'Identifier') return prop.key.name;
  if(prop.key?.type === 'StringLiteral') return prop.key.value;
  if(prop.key?.type === 'Literal' && typeof prop.key.value === 'string') return prop.key.value;
  return null;
}

function getStringValue(node, parent) {
  if(!node) return null;
  if(node.type === 'StringLiteral') return node.value;
  if(node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if(
    node.type === 'TemplateLiteral' &&
    parent?.type !== 'TaggedTemplateExpression' &&
    node.expressions?.length === 0 &&
    node.quasis?.length === 1
  ) {
    return node.quasis[0].value.cooked;
  }
  return null;
}

function isCountedByConstructorLiteral(node, ancestors) {
  const parent = ancestors[ancestors.length - 1];
  if(!parent) return false;
  if(
    (parent.type === 'ObjectProperty' || parent.type === 'Property') &&
    !parent.computed &&
    getPropKeyName(parent) === '_' &&
    parent.value === node &&
    ancestors[ancestors.length - 2]?.type === 'ObjectExpression'
  ) {
    return true;
  }
  if(
    parent.type === 'BinaryExpression' &&
    (parent.operator === '===' || parent.operator === '!==' || parent.operator === '==' || parent.operator === '!=') &&
    (isUnderscoreMember(parent.left) || isUnderscoreMember(parent.right))
  ) {
    return true;
  }
  if(
    parent.type === 'SwitchCase' &&
    parent.test === node &&
    ancestors[ancestors.length - 2]?.type === 'SwitchStatement' &&
    isUnderscoreMember(ancestors[ancestors.length - 2].discriminant)
  ) {
    return true;
  }
  return false;
}

/** AST visitor reporting Telegram constructor names used as plain strings in UI code. */
export function createConstructorNameVisitor(names, report, capabilities) {
  return (node, ancestors) => {
    const parent = ancestors[ancestors.length - 1];
    const str = getStringValue(node, parent);
    if(str === null || !names.has(str)) return;
    if(
      parent?.type === 'ImportDeclaration' ||
      parent?.type === 'ExportNamedDeclaration' ||
      parent?.type === 'ExportAllDeclaration' ||
      parent?.type === 'ImportExpression'
    ) {
      return;
    }
    if(parent?.type === 'CallExpression' && parent.callee?.type === 'Import') {
      return;
    }
    if(parent?.type === 'BinaryExpression' && parent.operator === 'in' && parent.left === node) {
      return;
    }
    if(parent?.type === 'CallExpression' && parent.callee?.property?.name === 'supports' &&
      parent.arguments[0] === node && capabilities?.has(str)) return;
    if(isCountedByConstructorLiteral(node, ancestors)) return;
    report(node, `'${str}'`);
  };
}

const TEMPLATE_LITERAL_RE = /\._\s*[!=]==?\s*['"][^'"]+['"]|\{\s*_\s*:\s*['"][^'"]+['"]/g;
const TEMPLATE_QUOTED_NAME_RE = /['`]([A-Za-z0-9_.]+)['`]/g;

/** Finds plain single-quoted or backticked Telegram constructor strings in a Vue template line. */
export function templateConstructorNames(line, names) {
  const coveredRanges = [];
  TEMPLATE_LITERAL_RE.lastIndex = 0;
  let match;
  while((match = TEMPLATE_LITERAL_RE.exec(line)) !== null) {
    coveredRanges.push([match.index, match.index + match[0].length]);
  }
  const out = [];
  TEMPLATE_QUOTED_NAME_RE.lastIndex = 0;
  while((match = TEMPLATE_QUOTED_NAME_RE.exec(line)) !== null) {
    const idx = match.index;
    if(coveredRanges.some(([start, end]) => idx >= start && idx < end)) continue;
    if(names.has(match[1])) {
      out.push(match[1]);
    }
  }
  return out;
}
