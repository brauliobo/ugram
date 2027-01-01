import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const flagsByRoot = new Map();

function requestFlags(root) {
  if(!flagsByRoot.has(root)) {
    const {API} = JSON.parse(readFileSync(join(root, 'src/scripts/out/schema.json'), 'utf8'));
    const flags = new Set();
    for(const {params} of API.methods) {
      for(const {name, type} of params) {
        if(name.includes('_') && /^flags\d*\.\d+\?true$/.test(type)) flags.add(name);
      }
    }
    flagsByRoot.set(root, flags);
  }
  return flagsByRoot.get(root);
}

const member = (node) => node?.type === 'MemberExpression' || node?.type === 'OptionalMemberExpression';
const name = (node) => node?.name ?? node?.value;

export function createRequestVisitor(root, push) {
  const flags = requestFlags(root);
  const aliases = new WeakMap();
  let scopes;
  const isErrorField = (node) => {
    if(!node) return false;
    if(node.type === 'Identifier') return scopes.some((scope) => aliases.get(scope)?.has(node.name)) || /^(?:err|error)(?:Type|Message)$/.test(node.name);
    if(node.type === 'LogicalExpression') return isErrorField(node.left) || isErrorField(node.right);
    if(node.type === 'ConditionalExpression') return isErrorField(node.consequent) || isErrorField(node.alternate);
    if(!member(node) || !['type', 'message'].includes(name(node.property))) return false;
    const owner = member(node.object) ? node.object.property : node.object;
    return /(?:err|error|failure|^e)$/i.test(name(owner));
  };
  const check = (field, code) => {
    if(code?.type === 'StringLiteral' && /^[A-Z][A-Z0-9_]+$/.test(code.value) && isErrorField(field)) {
      push('ui_rpc_error', code, code.value);
    }
  };
  return (node, ancestors) => {
    scopes = ancestors;
    if(node.type === 'StringLiteral' && flags.has(node.value)) push('ui_request_flag', node, node.value);
    if(node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && isErrorField(node.init)) {
      const scope = ancestors.findLast((parent) => ['BlockStatement', 'Program'].includes(parent.type));
      if(!aliases.has(scope)) aliases.set(scope, new Set());
      aliases.get(scope).add(node.id.name);
    }
    if(node.type === 'BinaryExpression' && ['===', '!==', '==', '!='].includes(node.operator)) {
      check(node.left, node.right);
      check(node.right, node.left);
    }
    if(node.type === 'SwitchStatement') {
      for(const entry of node.cases) check(node.discriminant, entry.test);
    }
    if((node.type === 'CallExpression' || node.type === 'OptionalCallExpression') && member(node.callee)) {
      const {object, property} = node.callee;
      const first = node.arguments[0];
      if(name(property) === 'getTopPeers' && first?.type === 'StringLiteral' && !flags.has(first.value)) {
        push('ui_request_flag', first, first.value);
      }
      if(['includes', 'startsWith', 'endsWith'].includes(name(property))) check(object, node.arguments[0]);
      if(name(property) === 'includes' && object.type === 'ArrayExpression') {
        for(const item of object.elements) check(node.arguments[0], item);
      }
    }
  };
}
