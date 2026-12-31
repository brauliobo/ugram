function getMemberPropName(node) {
  if(!node || (node.type !== 'MemberExpression' && node.type !== 'OptionalMemberExpression')) return null;
  if(!node.computed && node.property?.type === 'Identifier') return node.property.name;
  if(node.computed && (node.property?.type === 'StringLiteral' || (node.property?.type === 'Literal' && typeof node.property.value === 'string'))) {
    return node.property.value;
  }
  return null;
}

function getObjectPropKeyName(prop) {
  if(!prop || (prop.type !== 'ObjectProperty' && prop.type !== 'Property')) return null;
  if(!prop.computed && prop.key?.type === 'Identifier') return prop.key.name;
  if(prop.key?.type === 'StringLiteral') return prop.key.value;
  if(prop.key?.type === 'Literal' && typeof prop.key.value === 'string') return prop.key.value;
  return null;
}

function isBackendImportSpecifier(spec) {
  return spec === '@backend' ||
    spec === '@backend/index' ||
    spec === '@backend/index.js' ||
    spec === '@backend/runtime' ||
    spec === '@backend/runtime.js' ||
    /(?:^|\/)backend(?:\/(?:index|runtime)(?:\.js)?)?$/.test(spec);
}

function describeRef(ref) {
  if(!ref) return 'backend';
  switch(ref.kind) {
    case 'root': return 'backend';
    case 'view': return 'backend.forAccount(...)';
    case 'ack_view': return 'backend.acknowledged';
    case 'domain': return `backend.${ref.domain}`;
    case 'model': return 'backend.model';
    case 'model_domain': return `backend.model.${ref.domain}`;
    case 'events': return 'backend.events';
    case 'constants': return 'backend.constants';
    case 'capabilities': return 'backend.capabilities';
    case 'method': return ref.label;
    case 'forAccount_fn': return ref.label || 'backend.forAccount';
    case 'supports_fn': return ref.label || 'backend.supports';
    case 'value': return ref.label;
    default: return 'backend';
  }
}

class Scope {
  constructor(parent = null) {
    this.parent = parent;
    this.bindings = new Map();
    this.shadowed = new Set();
    this.methodTrackers = [];
  }

  define(name, ref) {
    this.shadowed.add(name);
    if(ref) {
      this.bindings.set(name, ref);
    } else {
      this.bindings.delete(name);
    }
  }

  declareShadow(name) {
    this.shadowed.add(name);
    this.bindings.delete(name);
  }

  lookup(name) {
    let cur = this;
    while(cur) {
      if(cur.bindings.has(name)) return cur.bindings.get(name);
      if(cur.shadowed.has(name)) return null;
      cur = cur.parent;
    }
    return undefined;
  }

  updateExisting(name, ref) {
    let cur = this;
    while(cur) {
      if(cur.shadowed.has(name) || cur.bindings.has(name)) {
        if(ref) cur.bindings.set(name, ref);
        else cur.bindings.delete(name);
        return;
      }
      cur = cur.parent;
    }
  }
}

function resolveMemberAccess(objRef, prop, schema) {
  if(!objRef || prop === null) return {ref: null, error: null};

  if(objRef.kind === 'root' || objRef.kind === 'view' || objRef.kind === 'ack_view') {
    if(schema.domains.has(prop)) {
      return {ref: {kind: 'domain', domain: prop}, error: null};
    }
    const allowedMap = objRef.kind === 'root' ? schema.runtimeMembers?.rootMembers :
      objRef.kind === 'view' ? schema.runtimeMembers?.viewMembers :
        schema.runtimeMembers?.ackViewMembers;
    if(allowedMap && allowedMap.has(prop)) {
      if(prop === 'model') return {ref: {kind: 'model'}, error: null};
      if(prop === 'events') return {ref: {kind: 'events'}, error: null};
      if(prop === 'constants') return {ref: {kind: 'constants'}, error: null};
      if(prop === 'capabilities') return {ref: {kind: 'capabilities'}, error: null};
      if(prop === 'acknowledged') return {ref: {kind: 'ack_view'}, error: null};
      if(prop === 'all') return {ref: {kind: 'view'}, error: null};
      if(prop === 'for' || prop === 'forAccount') {
        return {ref: {kind: 'forAccount_fn', label: `backend.${prop}`}, error: null};
      }
      if(prop === 'supports') {
        return {ref: {kind: 'supports_fn', label: 'backend.supports'}, error: null};
      }
      const memberKind = allowedMap.get(prop);
      if(memberKind === 'method') {
        return {ref: {kind: 'method', label: `backend.${prop}`, domainKind: 'view', name: prop}, error: null};
      }
      return {ref: {kind: 'value', label: `backend.${prop}`}, error: null};
    }
    return {ref: null, error: `unknown backend member "${describeRef(objRef)}.${prop}"`};
  }

  if(objRef.kind === 'domain') {
    const contract = schema.domains.get(objRef.domain);
    if(contract && contract.allMembers.has(prop)) {
      return {
        ref: {kind: 'method', label: `backend.${objRef.domain}.${prop}`, domainKind: 'domain', domain: objRef.domain, name: prop},
        error: null
      };
    }
    return {ref: null, error: `unknown member "${prop}" on backend.${objRef.domain}`};
  }

  if(objRef.kind === 'model') {
    if(schema.modelDomains.has(prop)) {
      return {ref: {kind: 'model_domain', domain: prop}, error: null};
    }
    return {ref: null, error: `unknown model domain "${prop}" on backend.model`};
  }

  if(objRef.kind === 'model_domain') {
    const fns = schema.modelDomains.get(objRef.domain);
    if(fns && fns.has(prop)) {
      return {
        ref: {kind: 'method', label: `backend.model.${objRef.domain}.${prop}`, domainKind: 'model_domain', domain: objRef.domain, name: prop},
        error: null
      };
    }
    return {ref: null, error: `unknown model function "${prop}" on backend.model.${objRef.domain}`};
  }

  if(objRef.kind === 'events') {
    if(schema.eventsMethods.has(prop)) {
      return {
        ref: {kind: 'method', label: `backend.events.${prop}`, domainKind: 'events', name: prop},
        error: null
      };
    }
    return {ref: null, error: `unknown events method "${prop}" on backend.events`};
  }

  if(objRef.kind === 'constants') {
    if(schema.constants.has(prop)) {
      return {ref: {kind: 'value', label: `backend.constants.${prop}`}, error: null};
    }
    return {ref: null, error: `unknown constant "${prop}" on backend.constants`};
  }

  if(objRef.kind === 'capabilities') {
    if(schema.capabilities.has(prop)) {
      return {ref: {kind: 'value', label: `backend.capabilities.${prop}`}, error: null};
    }
    return {ref: null, error: `unknown capability "${prop}" on backend.capabilities`};
  }

  if(objRef.kind === 'object') {
    if(objRef.props.has(prop)) {
      return {ref: objRef.props.get(prop), error: null};
    }
    return {ref: null, error: null};
  }

  return {ref: null, error: null};
}

function isComputedCheckableKind(kind) {
  return kind === 'root' ||
    kind === 'view' ||
    kind === 'ack_view' ||
    kind === 'domain' ||
    kind === 'model' ||
    kind === 'model_domain' ||
    kind === 'events';
}

function isFunctionUseContext(node, ancestors) {
  let child = node;
  for(let i = ancestors.length - 1; i >= 0; --i) {
    const parent = ancestors[i];
    if(!parent) return false;

    if(parent.type === 'ParenthesizedExpression' || parent.type === 'TSAsExpression' || parent.type === 'TSNonNullExpression') {
      child = parent;
      continue;
    }
    if(parent.type === 'CallExpression' || parent.type === 'OptionalCallExpression') {
      if(parent.callee === child) return true;
      if(Array.isArray(parent.arguments) && parent.arguments.includes(child)) return true;
      return false;
    }
    if(parent.type === 'NewExpression') {
      if(Array.isArray(parent.arguments) && parent.arguments.includes(child)) return true;
      return false;
    }
    if(parent.type === 'MemberExpression' || parent.type === 'OptionalMemberExpression') {
      if(parent.object === child && !parent.computed && parent.property?.type === 'Identifier') {
        const name = parent.property.name;
        if(name === 'bind' || name === 'call' || name === 'apply') {
          return true;
        }
      }
      return false;
    }
    if(parent.type === 'ReturnStatement') {
      return parent.argument === child;
    }
    if(parent.type === 'ArrowFunctionExpression') {
      return parent.body === child;
    }
    if(parent.type === 'ObjectProperty' || parent.type === 'Property') {
      return parent.value === child;
    }
    if(parent.type === 'ArrayExpression') {
      return true;
    }
    if(parent.type === 'SpreadElement') {
      return true;
    }
    if(parent.type === 'ExportDefaultDeclaration') {
      return parent.declaration === child;
    }
    if(parent.type === 'ConditionalExpression') {
      if(parent.test === child) return false;
      child = parent;
      continue;
    }
    if(parent.type === 'LogicalExpression') {
      if(parent.operator === '&&' && parent.left === child) return false;
      child = parent;
      continue;
    }
    if(parent.type === 'VariableDeclarator' && parent.init === child) {
      return 'stored';
    }
    if(parent.type === 'AssignmentExpression') {
      if(parent.left === child) return true;
      if(parent.right === child) return 'stored';
      return false;
    }
    if((parent.type === 'ClassProperty' || parent.type === 'PropertyDefinition') && parent.value === child) {
      return true;
    }
    return false;
  }
  return false;
}

function collectPatternNames(pattern, out = []) {
  if(!pattern) return out;
  if(pattern.type === 'Identifier') {
    out.push(pattern.name);
  } else if(pattern.type === 'AssignmentPattern') {
    collectPatternNames(pattern.left, out);
  } else if(pattern.type === 'RestElement') {
    collectPatternNames(pattern.argument, out);
  } else if(pattern.type === 'ObjectPattern') {
    for(const p of pattern.properties) {
      if(p.type === 'RestElement') collectPatternNames(p.argument, out);
      else collectPatternNames(p.value, out);
    }
  } else if(pattern.type === 'ArrayPattern') {
    for(const el of pattern.elements) collectPatternNames(el, out);
  }
  return out;
}

// The result of a query is a promise: testing it or wrapping it in a ref reads the promise itself.
function isUsedAsValue(call, ancestors) {
  const parent = ancestors[ancestors.length - 1];
  if(!parent) return false;
  if(parent.type === 'LogicalExpression' && parent.right === call) return isUsedAsValue(parent, ancestors.slice(0, -1));
  if(parent.type === 'UnaryExpression') return parent.operator === '!';
  if(parent.type === 'IfStatement' || parent.type === 'ConditionalExpression' || parent.type === 'WhileStatement') {
    return parent.test === call;
  }
  if(parent.type === 'LogicalExpression') return parent.left === call;
  if(parent.type === 'CallExpression') {
    return (parent.callee.name === 'ref' || parent.callee.name === 'shallowRef') && parent.arguments.includes(call);
  }
  return false;
}

export function analyzeBackendMembersInAst(ast, {file, lineOffset = 0, isUi = true, schema, findings}) {
  const rootScope = new Scope(null);
  const thisProps = new Map();
  const topLevelBindings = new Map();
  let importedBackend = false;

  const push = (rule, node, detail) => {
    const line = (node?.loc?.start?.line || 1) + lineOffset;
    findings.push({rule, file, line, detail});
  };

  // Pre-pass: collect imports of @backend and top-level/hoisted declarations
  for(const stmt of ast.program.body) {
    if(stmt.type === 'ImportDeclaration') {
      const spec = stmt.source?.value;
      const isBackend = typeof spec === 'string' && isBackendImportSpecifier(spec);
      for(const s of stmt.specifiers) {
        const localName = s.local?.name;
        if(!localName) continue;
        if(isBackend && (
          s.type === 'ImportDefaultSpecifier' ||
          (s.type === 'ImportSpecifier' && (s.imported?.name === 'backend' || s.imported?.value === 'backend'))
        )) {
          importedBackend = true;
          rootScope.define(localName, {kind: 'root'});
          topLevelBindings.set(localName, {kind: 'root'});
        } else {
          rootScope.declareShadow(localName);
        }
      }
    }
  }

  function evalExpr(node, scope, ancestors, {report = false} = {}) {
    if(!node || typeof node !== 'object') return null;

    if(node.type === 'ParenthesizedExpression' || node.type === 'TSAsExpression' || node.type === 'TSNonNullExpression') {
      return evalExpr(node.expression, scope, [...ancestors, node], {report});
    }

    if(node.type === 'Identifier') {
      const looked = scope.lookup(node.name);
      if(looked !== undefined) {
        if(report && looked?.kind === 'method' && looked.tracker) {
          const ctx = isFunctionUseContext(node, ancestors);
          if(ctx === true || ctx === 'stored') {
            looked.tracker.used = true;
          }
        }
        return looked;
      }
      if(node.name === 'backend') {
        return {kind: 'root'};
      }
      return null;
    }

    if(node.type === 'ThisExpression') {
      if(thisProps.size > 0) {
        return {kind: 'object', props: thisProps};
      }
      return null;
    }

    if(node.type === 'ObjectExpression') {
      const props = new Map();
      for(const prop of node.properties) {
        if(prop.type === 'ObjectProperty' || prop.type === 'Property') {
          const key = getObjectPropKeyName(prop);
          if(!key) continue;
          const valRef = evalExpr(prop.value, scope, [...ancestors, node, prop], {report: false});
          if(valRef) {
            props.set(key, valRef);
          }
        }
      }
      return props.size > 0 ? {kind: 'object', props} : null;
    }

    if(node.type === 'ConditionalExpression') {
      const cons = evalExpr(node.consequent, scope, [...ancestors, node], {report: false});
      const alt = evalExpr(node.alternate, scope, [...ancestors, node], {report: false});
      return cons || alt;
    }

    if(node.type === 'LogicalExpression') {
      if(node.operator === '||' || node.operator === '??') {
        const left = evalExpr(node.left, scope, [...ancestors, node], {report: false});
        const right = evalExpr(node.right, scope, [...ancestors, node], {report: false});
        return left || right;
      }
      if(node.operator === '&&') {
        return evalExpr(node.right, scope, [...ancestors, node], {report: false});
      }
      return null;
    }

    if(node.type === 'CallExpression' || node.type === 'OptionalCallExpression') {
      const calleeRef = evalExpr(node.callee, scope, [...ancestors, node], {report: false});
      if(calleeRef?.kind === 'forAccount_fn') {
        return {kind: 'view'};
      }
      return null;
    }

    if(node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression') {
      const objRef = evalExpr(node.object, scope, [...ancestors, node], {report: false});
      if(!objRef) return null;

      const prop = getMemberPropName(node);
      if(node.computed && prop === null) {
        if(report && isComputedCheckableKind(objRef.kind)) {
          push('backend_unknown_member', node, `computed access ${describeRef(objRef)}[...] cannot be checked`);
        }
        return null;
      }

      const {ref, error} = resolveMemberAccess(objRef, prop, schema);
      if(error && report) {
        push('backend_unknown_member', node, error);
      }
      if(ref && report && (ref.kind === 'method' || ref.kind === 'forAccount_fn' || ref.kind === 'supports_fn')) {
        const ctx = isFunctionUseContext(node, ancestors);
        if(!ctx) {
          push('backend_unknown_member', node, `method "${describeRef(ref)}" read as a property without being called or passed as a function`);
        }
        const call = ancestors[ancestors.length - 1];
        if(ref.domainKind === 'domain' && schema.domains.get(ref.domain).queries.has(ref.name) &&
            call?.callee === node && isUsedAsValue(call, ancestors.slice(0, -1))) {
          push('backend_unawaited_query', node, `${ref.label}() is a query used as a value`);
        }
        if(ref.kind === 'supports_fn') {
          const parent = ancestors[ancestors.length - 1];
          if((parent?.type === 'CallExpression' || parent?.type === 'OptionalCallExpression') && parent.callee === node) {
            const arg0 = parent.arguments?.[0];
            const feat = arg0?.type === 'StringLiteral' ? arg0.value :
              (arg0?.type === 'Literal' && typeof arg0.value === 'string' ? arg0.value : null);
            if(feat !== null && !schema.capabilities.has(feat)) {
              push('backend_unknown_member', arg0, `unknown feature "${feat}" passed to backend.supports()`);
            }
          }
        }
      }
      return ref;
    }

    return null;
  }

  function bindPattern(pattern, initRef, scope, isTopLevel = false) {
    if(!pattern) return;
    if(pattern.type === 'Identifier') {
      if(initRef?.kind === 'method' || initRef?.kind === 'forAccount_fn') {
        const tracker = {used: false, label: describeRef(initRef), node: pattern};
        scope.methodTrackers.push(tracker);
        const trackedRef = {...initRef, tracker};
        scope.define(pattern.name, trackedRef);
        if(isTopLevel) topLevelBindings.set(pattern.name, trackedRef);
      } else {
        scope.define(pattern.name, initRef);
        if(isTopLevel && initRef) topLevelBindings.set(pattern.name, initRef);
      }
      return;
    }

    if(pattern.type === 'AssignmentPattern') {
      const effectiveRef = initRef || evalExpr(pattern.right, scope, [], {report: false});
      bindPattern(pattern.left, effectiveRef, scope, isTopLevel);
      return;
    }

    if(pattern.type === 'ObjectPattern') {
      for(const prop of pattern.properties) {
        if(prop.type === 'RestElement') {
          for(const name of collectPatternNames(prop.argument)) {
            scope.declareShadow(name);
          }
          continue;
        }
        const key = getObjectPropKeyName(prop);
        if(initRef && key !== null) {
          const {ref, error} = resolveMemberAccess(initRef, key, schema);
          if(error) {
            push('backend_unknown_member', prop, error);
          }
          if(isUi && ref?.kind === 'domain') {
            push('ui_backend_domain_alias', prop, `destructure backend.${ref.domain}`);
          }
          bindPattern(prop.value, ref, scope, isTopLevel);
        } else {
          if(initRef && prop.computed && isComputedCheckableKind(initRef.kind)) {
            push('backend_unknown_member', prop, `computed destructuring on ${describeRef(initRef)} cannot be checked`);
          }
          for(const name of collectPatternNames(prop.value)) {
            scope.declareShadow(name);
          }
        }
      }
      return;
    }

    if(pattern.type === 'ArrayPattern') {
      for(const el of pattern.elements) {
        for(const name of collectPatternNames(el)) {
          scope.declareShadow(name);
        }
      }
    }
  }

  function flushMethodTrackers(scope) {
    for(const tracker of scope.methodTrackers) {
      if(!tracker.used) {
        push(
          'backend_unknown_member',
          tracker.node,
          `method "${tracker.label}" bound to "${tracker.node.name}" is never called or passed as a function`
        );
      }
    }
  }

  function visit(node, scope, ancestors) {
    if(!node || typeof node !== 'object') return;

    const isBlock = node.type === 'BlockStatement' ||
      node.type === 'ForStatement' ||
      node.type === 'ForInStatement' ||
      node.type === 'ForOfStatement' ||
      node.type === 'CatchClause';
    const isFunc = node.type === 'FunctionDeclaration' ||
      node.type === 'FunctionExpression' ||
      node.type === 'ArrowFunctionExpression' ||
      node.type === 'ObjectMethod' ||
      node.type === 'ClassMethod';

    if(isFunc) {
      if(node.id?.name) {
        scope.declareShadow(node.id.name);
      }
      const fnScope = new Scope(scope);
      for(const param of node.params || []) {
        if(param.type === 'Identifier' && (param.name === 'accountBackend' || (param.name === 'backend' && importedBackend))) {
          fnScope.define(param.name, {kind: 'view'});
        } else if(param.type === 'AssignmentPattern') {
          const defRef = evalExpr(param.right, fnScope, [...ancestors, node, param], {report: false});
          bindPattern(param.left, defRef, fnScope, false);
        } else if(param.type === 'ObjectPattern') {
          for(const p of param.properties) {
            if(p.type === 'ObjectProperty' || p.type === 'Property') {
              const key = getObjectPropKeyName(p);
              if(p.value?.type === 'AssignmentPattern') {
                const defRef = evalExpr(p.value.right, fnScope, [...ancestors, node, param, p], {report: false});
                bindPattern(p.value.left, defRef, fnScope, false);
              } else if(key === 'accountBackend' || (key === 'backend' && importedBackend)) {
                bindPattern(p.value, {kind: 'view'}, fnScope, false);
              } else {
                for(const name of collectPatternNames(p.value)) fnScope.declareShadow(name);
              }
            } else {
              for(const name of collectPatternNames(p)) fnScope.declareShadow(name);
            }
          }
        } else {
          for(const name of collectPatternNames(param)) {
            fnScope.declareShadow(name);
          }
        }
      }
      visit(node.body, fnScope, [...ancestors, node]);
      flushMethodTrackers(fnScope);
      return;
    }

    const activeScope = isBlock ? new Scope(scope) : scope;
    const nextAncestors = [...ancestors, node];

    if(node.type === 'VariableDeclarator') {
      const initRef = node.init ? evalExpr(node.init, activeScope, nextAncestors, {report: false}) : null;
      if(isUi && initRef?.kind === 'domain' && node.id?.type === 'Identifier') {
        push('ui_backend_domain_alias', node, `const ${node.id.name} = backend.${initRef.domain}`);
      }
      const isTopLevel = activeScope === rootScope;
      bindPattern(node.id, initRef, activeScope, isTopLevel);
      if(node.init) {
        visit(node.init, activeScope, nextAncestors);
      }
      return;
    }

    if(node.type === 'AssignmentExpression' && node.operator === '=') {
      const rightRef = evalExpr(node.right, activeScope, nextAncestors, {report: false});
      if(isUi && rightRef?.kind === 'domain') {
        push('ui_backend_domain_alias', node, `assign backend.${rightRef.domain}`);
      }
      if(node.left?.type === 'Identifier') {
        activeScope.updateExisting(node.left.name, rightRef);
      } else if(
        (node.left?.type === 'MemberExpression' || node.left?.type === 'OptionalMemberExpression') &&
        node.left.object?.type === 'ThisExpression'
      ) {
        const prop = getMemberPropName(node.left);
        if(prop) {
          if(rightRef) thisProps.set(prop, rightRef);
          else thisProps.delete(prop);
        }
      }
      visit(node.left, activeScope, nextAncestors);
      visit(node.right, activeScope, nextAncestors);
      return;
    }

    if(node.type === 'ClassProperty' || node.type === 'PropertyDefinition') {
      const propName = !node.computed && node.key?.type === 'Identifier' ? node.key.name : null;
      const valRef = node.value ? evalExpr(node.value, activeScope, nextAncestors, {report: false}) : null;
      if(isUi && valRef?.kind === 'domain') {
        push('ui_backend_domain_alias', node, `class field ${propName || ''}= backend.${valRef.domain}`);
      }
      if(propName && valRef) {
        thisProps.set(propName, valRef);
      }
      if(node.value) {
        visit(node.value, activeScope, nextAncestors);
      }
      return;
    }

    if(node.type === 'ObjectProperty' || node.type === 'Property') {
      const parent = ancestors[ancestors.length - 1];
      if(parent?.type === 'ObjectExpression') {
        const valRef = evalExpr(node.value, activeScope, nextAncestors, {report: false});
        if(isUi && valRef?.kind === 'domain') {
          const key = getObjectPropKeyName(node) || '<computed>';
          push('ui_backend_domain_alias', node, `object property ${key}: backend.${valRef.domain}`);
        }
      }
    }

    if(node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression') {
      evalExpr(node, activeScope, ancestors, {report: true});
    } else if(node.type === 'Identifier') {
      evalExpr(node, activeScope, ancestors, {report: true});
    }

    for(const [key, value] of Object.entries(node)) {
      if(key === 'loc' || key === 'start' || key === 'end' || key === 'tokens' || key === 'comments' || key === 'errors') {
        continue;
      }
      if(Array.isArray(value)) {
        for(const child of value) visit(child, activeScope, nextAncestors);
      } else if(value && typeof value === 'object' && value.type) {
        visit(value, activeScope, nextAncestors);
      }
    }

    if(isBlock) {
      flushMethodTrackers(activeScope);
    }
  }

  for(const stmt of ast.program.body) {
    visit(stmt, rootScope, [ast.program]);
  }
  flushMethodTrackers(rootScope);

  return topLevelBindings;
}

const TEMPLATE_CHAIN_RE = /\b([A-Za-z_$][\w$]*)((?:\s*\?\.\s*|\s*\.\s*)[A-Za-z_$][\w$]*|\s*\?\.\s*\[[^\]]*\]|\s*\[[^\]]*\]|\s*\(\s*[^()]*\s*\))+/g;

export function scanVueTemplateBackendMembers(template, {file, schema, findings, topLevelBindings = new Map()}) {
  const roots = new Map([['backend', {kind: 'root'}]]);
  for(const [name, ref] of topLevelBindings.entries()) {
    roots.set(name, ref);
  }

  const lines = template.code.split('\n');
  let inHtmlComment = false;
  for(let i = 0; i < lines.length; ++i) {
    let line = lines[i];
    if(template.lang === 'pug') {
      if(line.trim().startsWith('//')) continue;
    } else {
      if(inHtmlComment) {
        const endIdx = line.indexOf('-->');
        if(endIdx === -1) continue;
        line = line.slice(endIdx + 3);
        inHtmlComment = false;
      }
      line = line.replace(/<!--[\s\S]*?-->/g, '');
      const startIdx = line.indexOf('<!--');
      if(startIdx !== -1) {
        line = line.slice(0, startIdx);
        inHtmlComment = true;
      }
    }

    const lineNum = template.lineOffset + i + 1;
    TEMPLATE_CHAIN_RE.lastIndex = 0;
    let match;
    while((match = TEMPLATE_CHAIN_RE.exec(line)) !== null) {
      const rootName = match[1];
      if(!roots.has(rootName)) continue;
      // Avoid matching property access like `foo.backend.bar`
      const before = match.index > 0 ? line[match.index - 1] : '';
      if(before === '.') continue;

      let ref = roots.get(rootName);
      const rest = match[0].slice(rootName.length);
      const segRe = /(?:\??\.\s*([A-Za-z_$][\w$]*)|\??\.\s*\[([^\]]*)\]|\[([^\]]*)\]|\(\s*[^()]*\s*\))/g;
      let seg;
      let called = false;
      while((seg = segRe.exec(rest)) !== null) {
        const token = seg[0];
        if(token.startsWith('(')) {
          if(ref?.kind === 'forAccount_fn') {
            ref = {kind: 'view'};
          } else if(ref?.kind === 'supports_fn') {
            const inner = token.slice(1, -1).trim();
            const strMatch = inner.match(/^(['"])([^'"]*)\1$/);
            if(strMatch && !schema.capabilities.has(strMatch[2])) {
              findings.push({
                rule: 'backend_unknown_member',
                file,
                line: lineNum,
                detail: `template:unknown feature "${strMatch[2]}" passed to backend.supports()`
              });
            }
            called = true;
            ref = null;
          } else if(ref?.kind === 'method') {
            called = true;
            ref = null;
          } else {
            ref = null;
          }
          continue;
        }
        if(!ref) break;

        if(seg[1]) {
          const {ref: nextRef, error} = resolveMemberAccess(ref, seg[1], schema);
          if(error) {
            findings.push({rule: 'backend_unknown_member', file, line: lineNum, detail: `template:${error}`});
            ref = null;
            break;
          }
          ref = nextRef;
        } else {
          const rawExpr = (seg[2] ?? seg[3] ?? '').trim();
          const strMatch = rawExpr.match(/^(['"])([^'"]*)\1$/);
          if(strMatch) {
            const {ref: nextRef, error} = resolveMemberAccess(ref, strMatch[2], schema);
            if(error) {
              findings.push({rule: 'backend_unknown_member', file, line: lineNum, detail: `template:${error}`});
              ref = null;
              break;
            }
            ref = nextRef;
          } else if(isComputedCheckableKind(ref.kind)) {
            findings.push({
              rule: 'backend_unknown_member',
              file,
              line: lineNum,
              detail: `template:computed access ${describeRef(ref)}[${rawExpr}] cannot be checked`
            });
            ref = null;
            break;
          } else {
            ref = null;
            break;
          }
        }
      }

      if(ref && !called && (ref.kind === 'method' || ref.kind === 'forAccount_fn')) {
        // Allow event handlers like @click="backend.domain.method" or v-on:click="backend.domain.method"
        const prefix = line.slice(0, match.index);
        const isHandlerBinding = /(?:@[\w.-]+|v-on:[\w.-]+)\s*=\s*["']\s*$/.test(prefix);
        if(!isHandlerBinding) {
          findings.push({
            rule: 'backend_unknown_member',
            file,
            line: lineNum,
            detail: `template:method "${describeRef(ref)}" read as a property without being called`
          });
        }
      }
    }
  }
}
