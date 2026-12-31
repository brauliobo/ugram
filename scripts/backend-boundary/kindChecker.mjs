import {dirname, join, resolve} from 'node:path';
import {ROOT} from '../api-registry/extractor.mjs';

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

function resolveEnumSourceMaps(spec, file, root, kindEnums) {
  const kindsFile = join(root, 'src', 'backend', 'model', 'kinds.js');
  const inputFile = join(root, 'src', 'backend', 'model', 'input.js');
  const constantsFile = join(root, 'src', 'backend', 'constants.js');
  const eventsFile = join(root, 'src', 'backend', 'contract', 'events.js');
  const uiEventsFile = join(root, 'src', 'ui', 'uiEvents.js');
  const modelIndexFile = join(root, 'src', 'backend', 'model', 'index.js');
  const backendIndexFile = join(root, 'src', 'backend', 'index.js');

  const mergeFiles = (...files) => {
    const out = new Map();
    for(const f of files) {
      const m = kindEnums.byFile.get(f);
      if(!m) continue;
      for(const [name, keys] of m.entries()) out.set(name, keys);
    }
    return out.size ? out : null;
  };

  const normalized = spec.replace(/\.js$/, '');
  if(normalized === '@backend/model' || normalized === '@backend/model/index' || normalized === '@/backend/model' || normalized === '@/backend/model/index') {
    return mergeFiles(kindsFile, inputFile);
  }
  if(normalized === '@backend/model/kinds' || normalized === '@/backend/model/kinds') {
    return mergeFiles(kindsFile);
  }
  if(normalized === '@backend/model/input' || normalized === '@/backend/model/input') {
    return mergeFiles(inputFile);
  }
  if(normalized === '@backend/constants' || normalized === '@/backend/constants') {
    return mergeFiles(constantsFile);
  }
  if(normalized === '@backend' || normalized === '@backend/index' || normalized === '@/backend' || normalized === '@/backend/index' || normalized === '@backend/contract/events' || normalized === '@/backend/contract/events') {
    return mergeFiles(eventsFile);
  }
  if(normalized === '@/ui/uiEvents' || normalized === '@ui/uiEvents') {
    return mergeFiles(uiEventsFile);
  }

  if(spec.startsWith('.')) {
    const baseDir = dirname(join(root, file));
    let target = resolve(baseDir, spec);
    if(!target.endsWith('.js')) target = `${target}.js`;
    if(target === modelIndexFile) return mergeFiles(kindsFile, inputFile);
    if(target === backendIndexFile) return mergeFiles(eventsFile);
    if(kindEnums.byFile.has(target)) return mergeFiles(target);
  }

  return null;
}

function isCheckedLookupContext(node, ancestors) {
  let child = node;
  for(let i = ancestors.length - 1; i >= 0; --i) {
    const parent = ancestors[i];
    if(!parent) return false;
    if(parent.type === 'ParenthesizedExpression' || parent.type === 'TSAsExpression' || parent.type === 'TSNonNullExpression') {
      child = parent;
      continue;
    }
    if(parent.type === 'LogicalExpression' && (parent.operator === '||' || parent.operator === '??') && parent.left === child) {
      return true;
    }
    if((parent.type === 'IfStatement' || parent.type === 'ConditionalExpression' || parent.type === 'WhileStatement') && parent.test === child) {
      return true;
    }
    if(parent.type === 'UnaryExpression' && (parent.operator === '!' || parent.operator === 'typeof')) {
      return true;
    }
    if(parent.type === 'CallExpression' && parent.callee?.type === 'Identifier' && (parent.callee.name === 'Boolean' || parent.callee.name === 'expect') && parent.arguments[0] === child) {
      return true;
    }
    if(parent.type === 'BinaryExpression' && (parent.operator === '===' || parent.operator === '!==' || parent.operator === '==' || parent.operator === '!=')) {
      const other = parent.left === child ? parent.right : parent.left;
      if((other?.type === 'Identifier' && other.name === 'undefined') || other?.type === 'NullLiteral' || (other?.type === 'Literal' && other.value === null)) {
        return true;
      }
    }
    if(parent.type === 'VariableDeclarator' && parent.init === child && parent.id?.type === 'Identifier') {
      return 'stored';
    }
    return false;
  }
  return false;
}

function collectPatternNames(pattern, out = []) {
  if(!pattern) return out;
  if(pattern.type === 'Identifier') out.push(pattern.name);
  else if(pattern.type === 'AssignmentPattern') collectPatternNames(pattern.left, out);
  else if(pattern.type === 'RestElement') collectPatternNames(pattern.argument, out);
  else if(pattern.type === 'ObjectPattern') {
    for(const p of pattern.properties) {
      if(p.type === 'RestElement') collectPatternNames(p.argument, out);
      else collectPatternNames(p.value, out);
    }
  } else if(pattern.type === 'ArrayPattern') {
    for(const el of pattern.elements) collectPatternNames(el, out);
  }
  return out;
}

class KindScope {
  constructor(parent = null) {
    this.parent = parent;
    this.bindings = new Map();
    this.shadowed = new Set();
    this.lookupTrackers = [];
  }

  define(name, ref) {
    this.shadowed.add(name);
    if(ref) this.bindings.set(name, ref);
    else this.bindings.delete(name);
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
}

export function analyzeKindEnumsInAst(ast, {file, lineOffset = 0, root = ROOT, schema, findings}) {
  const kindEnums = schema?.kindEnums;
  if(!kindEnums || kindEnums.byName.size === 0) return new Map();

  const rootScope = new KindScope(null);
  const topLevelBindings = new Map();

  for(const stmt of ast.program.body) {
    if(stmt.type !== 'ImportDeclaration') continue;
    const spec = stmt.source?.value;
    if(typeof spec !== 'string') continue;
    const enumMap = resolveEnumSourceMaps(spec, file, root, kindEnums);
    for(const s of stmt.specifiers) {
      const localName = s.local?.name;
      if(!localName) continue;
      if(enumMap) {
        if(s.type === 'ImportSpecifier') {
          const importedName = s.imported?.type === 'Identifier' ? s.imported.name : s.imported?.value;
          if(importedName && enumMap.has(importedName)) {
            const ref = {kind: 'enum', name: importedName, keys: enumMap.get(importedName)};
            rootScope.define(localName, ref);
            topLevelBindings.set(localName, ref);
            continue;
          }
        } else if(s.type === 'ImportNamespaceSpecifier') {
          const ref = {kind: 'namespace', enums: enumMap};
          rootScope.define(localName, ref);
          topLevelBindings.set(localName, ref);
          continue;
        }
      }
      rootScope.declareShadow(localName);
    }
  }

  if(topLevelBindings.size === 0) return topLevelBindings;

  const push = (node, detail) => {
    const line = (node?.loc?.start?.line || 1) + lineOffset;
    findings.push({rule: 'backend_unknown_kind', file, line, detail});
  };

  function evalRef(node, scope, ancestors, {report = false} = {}) {
    if(!node || typeof node !== 'object') return null;
    if(node.type === 'ParenthesizedExpression' || node.type === 'TSAsExpression' || node.type === 'TSNonNullExpression') {
      return evalRef(node.expression, scope, [...ancestors, node], {report});
    }
    if(node.type === 'Identifier') {
      const ref = scope.lookup(node.name);
      if(report && ref?.kind === 'lookup_var' && ref.tracker) {
        const ctx = isCheckedLookupContext(node, ancestors);
        if(ctx === true) ref.tracker.checked = true;
      }
      return ref || null;
    }
    if(node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression') {
      const objRef = evalRef(node.object, scope, [...ancestors, node], {report: false});
      if(!objRef) return null;
      const prop = getMemberPropName(node);

      if(objRef.kind === 'namespace') {
        if(node.computed && prop === null) {
          if(report) push(node, 'computed access on kind enum namespace cannot be checked');
          return null;
        }
        if(prop !== null && objRef.enums.has(prop)) {
          return {kind: 'enum', name: prop, keys: objRef.enums.get(prop)};
        }
        return null;
      }

      if(objRef.kind === 'enum') {
        if(node.computed && prop === null) {
          if(report) {
            const ctx = isCheckedLookupContext(node, ancestors);
            if(ctx === false) {
              push(node, `unchecked computed access ${objRef.name}[...]`);
            }
          }
          return {kind: 'computed_lookup', enumName: objRef.name, node};
        }
        if(prop !== null && !objRef.keys.has(prop)) {
          if(report) {
            push(node, `unknown member "${prop}" on ${objRef.name}`);
          }
        }
        return null;
      }
    }
    return null;
  }

  function flushTrackers(scope) {
    for(const t of scope.lookupTrackers) {
      if(!t.checked) {
        push(t.node, `unchecked computed access ${t.enumName}[...] bound to "${t.varName}"`);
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
      if(node.id?.name) scope.declareShadow(node.id.name);
      const fnScope = new KindScope(scope);
      for(const p of node.params || []) {
        for(const name of collectPatternNames(p)) fnScope.declareShadow(name);
      }
      visit(node.body, fnScope, [...ancestors, node]);
      flushTrackers(fnScope);
      return;
    }

    const activeScope = isBlock ? new KindScope(scope) : scope;
    const nextAncestors = [...ancestors, node];

    if(node.type === 'VariableDeclarator') {
      const initRef = node.init ? evalRef(node.init, activeScope, nextAncestors, {report: false}) : null;
      if(node.id?.type === 'Identifier') {
        if(initRef?.kind === 'enum' || initRef?.kind === 'namespace') {
          activeScope.define(node.id.name, initRef);
          if(activeScope === rootScope) topLevelBindings.set(node.id.name, initRef);
        } else if(initRef?.kind === 'computed_lookup') {
          const tracker = {checked: false, enumName: initRef.enumName, node: initRef.node, varName: node.id.name};
          activeScope.lookupTrackers.push(tracker);
          activeScope.define(node.id.name, {kind: 'lookup_var', tracker});
        } else {
          activeScope.declareShadow(node.id.name);
        }
      } else if(node.id?.type === 'ObjectPattern' && initRef?.kind === 'enum') {
        for(const prop of node.id.properties) {
          if(prop.type === 'RestElement') {
            for(const name of collectPatternNames(prop.argument)) activeScope.declareShadow(name);
            continue;
          }
          const key = getObjectPropKeyName(prop);
          if(key !== null && !initRef.keys.has(key)) {
            push(prop, `unknown destructured member "${key}" on ${initRef.name}`);
          } else if(key === null && prop.computed) {
            push(prop, `computed destructuring on ${initRef.name}`);
          }
          for(const name of collectPatternNames(prop.value)) activeScope.declareShadow(name);
        }
      } else {
        for(const name of collectPatternNames(node.id)) activeScope.declareShadow(name);
      }
      if(node.init) visit(node.init, activeScope, nextAncestors);
      return;
    }

    if(node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression' || node.type === 'Identifier') {
      evalRef(node, activeScope, ancestors, {report: true});
    }

    for(const [k, v] of Object.entries(node)) {
      if(k === 'loc' || k === 'start' || k === 'end' || k === 'tokens' || k === 'comments' || k === 'errors') continue;
      if(Array.isArray(v)) {
        for(const child of v) visit(child, activeScope, nextAncestors);
      } else if(v && typeof v === 'object' && v.type) {
        visit(v, activeScope, nextAncestors);
      }
    }

    if(isBlock) flushTrackers(activeScope);
  }

  for(const stmt of ast.program.body) {
    visit(stmt, rootScope, [ast.program]);
  }
  flushTrackers(rootScope);

  return topLevelBindings;
}

export function scanVueTemplateKindEnums(template, {file, findings, topLevelKindBindings}) {
  if(!topLevelKindBindings || topLevelKindBindings.size === 0) return;

  const lines = template.code.split('\n');
  let inHtmlComment = false;
  const re = /\b([A-Za-z_$][\w$]*)\s*(?:\??\.\s*([A-Za-z_$][\w$]*)|\??\.\s*\[([^\]]*)\]|\[([^\]]*)\])/g;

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
    re.lastIndex = 0;
    let m;
    while((m = re.exec(line)) !== null) {
      const localName = m[1];
      if(!topLevelKindBindings.has(localName)) continue;
      if(m.index > 0 && line[m.index - 1] === '.') continue;
      const ref = topLevelKindBindings.get(localName);
      if(ref.kind !== 'enum') continue;

      if(m[2]) {
        if(!ref.keys.has(m[2])) {
          findings.push({
            rule: 'backend_unknown_kind',
            file,
            line: lineNum,
            detail: `template:unknown member "${m[2]}" on ${ref.name}`
          });
        }
      } else {
        const rawExpr = (m[3] ?? m[4] ?? '').trim();
        const strMatch = rawExpr.match(/^(['"])([^'"]*)\1$/);
        if(strMatch) {
          if(!ref.keys.has(strMatch[2])) {
            findings.push({
              rule: 'backend_unknown_kind',
              file,
              line: lineNum,
              detail: `template:unknown member "${strMatch[2]}" on ${ref.name}`
            });
          }
        } else {
          // Allow checked lookup like Enum[x] ?? ... or Enum[x] || ...
          const after = line.slice(m.index + m[0].length).trimStart();
          if(!after.startsWith('??') && !after.startsWith('||')) {
            findings.push({
              rule: 'backend_unknown_kind',
              file,
              line: lineNum,
              detail: `template:unchecked computed access ${ref.name}[${rawExpr}]`
            });
          }
        }
      }
    }
  }
}
