import {getPropKey} from '../backend-boundary/contract.mjs';
import {resolveImport} from '../check-worker-boundary.mjs';
import {finiteStrings, memberName} from '../api-registry/extractor.mjs';

const BUILT_INS = new Set([Object, Function, Array, String, Number, RegExp, Date, Map, Set, WeakMap, Promise, ArrayBuffer]
.flatMap((type) => [...Object.getOwnPropertyNames(type), ...Object.getOwnPropertyNames(type.prototype)]));
const SKIPPED = new Set(['loc', 'start', 'end', 'extra', 'leadingComments', 'trailingComments', 'innerComments']);

const isFunction = (node) => /Function(Expression|Declaration)$/.test(node?.type);
const isMember = (node) => /MemberExpression$/.test(node?.type);

/** Call graph of one provider. Every class member, function and object property is a node. */
export function createCallGraph(modules, receivers = new Map()) {
  const nodes = [];
  const files = new Map();
  const classes = new Map();
  const callables = new Map();
  const calls = [];

  const add = (map, key, value) => map.has(key) ? map.get(key).push(value) : map.set(key, [value]);

  function createNode(file, name, ast, owner) {
    const node = {id: nodes.length, file, name, owner, line: ast.loc.start.line, end: ast.loc.end.line, refs: [], children: [], edges: new Set()};
    nodes.push(node);
    return node;
  }

  function collect(file, program) {
    const module = {imports: new Map(), names: new Map(), members: new Map(), exports: new Map(), strings: new Map(), values: new Map()};
    module.scope = createNode(file, 'module scope', program);
    files.set(file, module);

    function classMember(owner, name, ast, method) {
      const node = createNode(file, name, ast, owner);
      add(owner.members, name, node);
      if(method) add(callables, name, node);
      return node;
    }

    function child(parent, name, ast, callable) {
      const node = createNode(file, name, ast, parent.owner);
      if(parent !== module.scope) {
        parent.children.push(node);
        parent.edges.add(node);
      }
      if(callable) add(callables, name, node);
      return node;
    }

    function visitClass(ast, parent) {
      const owner = {file, name: ast.id?.name, bases: ast.superClass ? [ast.superClass] : [], members: new Map()};
      if(owner.name) classes.set(file + '#' + owner.name, owner);
      if(ast.superClass) visit(ast.superClass, parent);
      for(const member of ast.body.body) {
        const name = member.key?.name ?? member.key?.value ?? 'static block';
        const node = classMember(owner, name, member, member.type !== 'ClassProperty' || isFunction(member.value));
        visitChildren(member, node);
      }
    }

    function visit(ast, current) {
      if(!ast?.type) return;
      if(ast.type === 'ImportDeclaration') {
        for(const spec of ast.specifiers) {
          const name = spec.imported?.name ?? (spec.type === 'ImportDefaultSpecifier' ? 'default' : '*');
          module.imports.set(spec.local.name, {source: ast.source.value, name});
        }
        return;
      }
      if(/^Class(Declaration|Expression)$/.test(ast.type)) return visitClass(ast, current);
      if(ast.type === 'ExportDefaultDeclaration') module.exports.set('default', ast.declaration.id?.name ?? ast.declaration.name ?? 'default');
      if(ast.type === 'ExportNamedDeclaration') {
        for(const spec of ast.specifiers) {
          const name = spec.local?.name;
          module.exports.set(spec.exported.name, name);
          if(ast.source && name) module.imports.set(name, {source: ast.source.value, name});
        }
      }
      if(ast.type === 'FunctionDeclaration') {
        const node = child(current, ast.id?.name ?? 'default', ast);
        node.params = ast.params;
        add(module.names, node.name, node);
        return visitChildren(ast, node);
      }
      if(ast.type === 'VariableDeclarator' && ast.id.type === 'Identifier' && ast.init) {
        if(current !== module.scope && !isFunction(ast.init)) {
          const strings = finiteStrings(ast.init);
          if(strings.length) module.strings.set(ast.id.name, [...module.strings.get(ast.id.name) ?? [], ...strings]);
          add(module.values, ast.id.name, {file, ast: ast.init});
          return visit(ast.init, current);
        }
        const node = child(current, ast.id.name, ast);
        node.params = ast.init.params;
        add(module.names, node.name, node);
        return visit(ast.init, node);
      }
      if(ast.type === 'ObjectProperty' || ast.type === 'ObjectMethod') {
        const name = getPropKey(ast);
        if(name === null) return visitChildren(ast, current);
        const node = child(current, name, ast, ast.type === 'ObjectMethod' || isFunction(ast.value));
        add(module.members, name, node);
        return ast.type === 'ObjectMethod' ? visitChildren(ast, node) : visit(ast.value, node);
      }
      if(ast.type === 'AssignmentExpression' && ast.left.object?.type === 'ThisExpression' && /^(constructor|after)$/.test(current.name)) {
        const node = classMember(current.owner, memberName(ast.left), ast, isFunction(ast.right));
        if(!isFunction(ast.right)) current.edges.add(node);
        return visit(ast.right, node);
      }
      if(ast.type === 'CallExpression') visitMixin(ast);
      const [receiver, method] = ast.type === 'ArrayExpression' ? ast.elements : ast.arguments ?? [];
      if(receivers.has(receiver?.value)) {
        for(const name of finiteStrings(method, module.strings)) current.refs.push({receiver: receiver.value, name});
      }
      if(ast.type === 'CallExpression' && ast.callee.type === 'Identifier') calls.push({file, callee: ast.callee.name, args: ast.arguments});
      if(isMember(ast)) {
        const name = memberName(ast);
        const object = ast.object;
        if(name) current.refs.push({name, self: object.type === 'ThisExpression', receiver: memberName(object) ?? object.name});
        visit(object, current);
        if(ast.computed) visit(ast.property, current);
        return;
      }
      if(ast.type === 'Identifier') return current.refs.push({name: ast.name, local: true});
      visitChildren(ast, current);
    }

    function visitMixin({callee, arguments: args}) {
      const target = callee.name === 'applyMixins' ? args[0] :
        memberName(callee) === 'assign' && memberName(args[0]) === 'prototype' ? args[0].object : undefined;
      if(!target) return;
      const bases = callee.name === 'applyMixins' ? args[1].elements : args.slice(1);
      classes.get(file + '#' + target.name).bases.push(...bases);
    }

    function visitChildren(ast, current) {
      for(const [key, value] of Object.entries(ast)) {
        if(SKIPPED.has(key) || !value || typeof value !== 'object') continue;
        if(key === 'key' && !ast.computed) continue;
        if(Array.isArray(value)) for(const item of value) visit(item, current);
        else visit(value, current);
      }
    }

    for(const statement of program.body) visit(statement, module.scope);
  }

  function resolveName(file, name, seen = new Set()) {
    const key = file + '#' + name;
    const module = files.get(file);
    if(!module || seen.has(key)) return {};
    seen.add(key);
    const entry = module.imports.get(name);
    if(!entry) {
      const local = module.exports.get(name);
      if(local && local !== name) return resolveName(file, local, seen);
      return {file, owner: classes.get(key), nodes: module.names.get(name)};
    }
    const target = resolveImport(entry.source, file);
    return target ? resolveName(target, entry.name, seen) : {};
  }

  const families = new Map();

  function linkFamilies() {
    for(const owner of classes.values()) families.set(owner, new Set([owner]));
    for(const owner of classes.values()) {
      for(const base of owner.bases) {
        const {owner: parent, file, nodes: [constant] = []} = resolveName(owner.file, base.name);
        let relative = parent;
        if(!relative && constant) {
          relative = {file, name: base.name, members: new Map()};
          for(const node of constant.children) {
            add(relative.members, node.name, node);
            adopt(node, relative);
          }
          families.set(relative, new Set([relative]));
        }
        if(!relative) continue;
        const merged = new Set([...families.get(owner), ...families.get(relative)]);
        for(const member of merged) families.set(member, merged);
      }
    }
  }

  function adopt(node, owner) {
    if(node.owner) return;
    node.owner = owner;
    for(const inner of node.children) adopt(inner, owner);
  }

  function bindArguments() {
    const bind = (target, pattern, file, ast) => {
      if(pattern?.type === 'Identifier') add(files.get(target).values, pattern.name, {file, ast});
      if(pattern?.type !== 'ObjectPattern' || ast?.type !== 'ObjectExpression') return;
      for(const property of ast.properties) {
        const parameter = pattern.properties.find((item) => getPropKey(item) === getPropKey(property));
        if(parameter) bind(target, parameter.value, file, property.value ?? property);
      }
    };
    for(const {file, callee, args} of calls) {
      for(const {file: target, params = []} of resolveName(file, callee).nodes ?? []) {
        params.forEach((pattern, index) => bind(target, pattern, file, args[index]));
      }
    }
  }

  /** The factories or objects a local variable or parameter may hold. */
  function resolveValue(file, name, seen = new Set()) {
    const key = file + '#' + name;
    if(seen.has(key)) return [];
    seen.add(key);
    return (files.get(file).values.get(name) ?? []).flatMap(({file: origin, ast}) => {
      const source = /^(Call|Await)Expression$/.test(ast?.type) ? (ast.argument ?? ast).callee : ast;
      if(source?.type !== 'Identifier') return [];
      return [...resolveName(origin, source.name).nodes ?? [], ...resolveValue(origin, source.name, seen)];
    });
  }

  const descendants = (node) => node.children.flatMap((inner) => [inner, ...descendants(inner)]);

  function findMembers(owner, name) {
    return [...families.get(owner) ?? []].flatMap((relative) => relative.members.get(name) ?? []);
  }

  function resolveReference(node, {name, self, receiver, local}) {
    if(local) {
      const {nodes: found, owner} = resolveName(node.file, name);
      return found ?? (owner ? findMembers(owner, 'constructor') : []);
    }
    if(self) {
      const members = findMembers(node.owner, name);
      if(members.length) return members;
    }
    const target = receivers.get(receiver);
    if(target) return findMembers(classes.get(target.file + '#' + target.name), name);
    const named = receiver && resolveName(node.file, receiver);
    const holders = receiver ? [...named.nodes ?? [], ...resolveValue(node.file, receiver)] : [];
    const members = holders.flatMap(descendants).filter((entry) => entry.name === name);
    if(members.length) return members;
    if(named?.owner) return findMembers(named.owner, name);
    const candidates = BUILT_INS.has(name) ? [] : (callables.get(name) ?? []).filter((entry) => entry !== node);
    return new Set(candidates.map((entry) => entry.owner ?? entry.file)).size === 1 ? candidates : [];
  }

  for(const [file, {program}] of modules) collect(file, program);
  linkFamilies();
  bindArguments();
  for(const node of nodes) for(const ref of node.refs) for(const target of resolveReference(node, ref)) node.edges.add(target);

  return {
    nodes,
    modules: files,
    resolve: resolveName,
    nodeAt(file, line) {
      let found = files.get(file).scope;
      for(const node of nodes) {
        if(node.file === file && node.line <= line && node.end >= line && node.end - node.line <= found.end - found.line) found = node;
      }
      return found;
    },
    reach(roots) {
      const previous = new Map(roots.map((node) => [node, undefined]));
      for(const node of previous.keys()) for(const edge of node.edges) if(!previous.has(edge)) previous.set(edge, node);
      return previous;
    }
  };
}
