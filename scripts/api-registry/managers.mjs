import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {getPropKey, unwrapFreeze} from '../backend-boundary/contract.mjs';
import {resolveImport} from '../check-worker-boundary.mjs';
import {memberName, parseSource, ROOT, walk} from './extractor.mjs';

export const MANAGER_FACTORY = 'src/lib/appManagers/createManagers.js';

export function isFunction(node) {
  return node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression';
}

export function loadManagers(parser) {
  const modules = new Map();

  function indexModule(file) {
    if(modules.has(file)) return modules.get(file);
    const {program} = parseSource(readFileSync(join(ROOT, file), 'utf8'), file, parser);
    const imports = new Map();
    const classes = new Map();
    const mixins = new Map();
    const constants = new Map();
    const result = {file, imports, classes, mixins, constants};
    for(const stmt of program.body) {
      const node = stmt.declaration ?? stmt;
      const call = node.expression;
      if(node.type === 'ImportDeclaration') {
        for(const spec of node.specifiers) {
          imports.set(spec.local.name, {source: node.source.value, name: spec.imported?.name ?? spec.local.name});
        }
      } else if(node.type === 'FunctionDeclaration' && node.id?.name === 'createManagers') {
        result.managerFactory = node.body;
      } else if(node.type === 'VariableDeclaration') {
        for(const {id, init} of node.declarations) constants.set(id.name, unwrapFreeze(init));
      } else if(node.type === 'ClassDeclaration') {
        const methods = new Set();
        for(const member of node.body.body) {
          if(member.static) continue;
          if(member.kind === 'method' || isFunction(member.value)) methods.add(member.key.name);
          if(member.kind === 'constructor') {
            for(const {expression} of member.body.body) {
              if(expression?.left?.object?.type === 'ThisExpression' && isFunction(expression.right)) {
                methods.add(memberName(expression.left));
              }
            }
          }
        }
        classes.set(node.id.name, {methods, parent: node.superClass?.name});
      } else if(call?.callee?.name === 'applyMixins') {
        const [target, bases] = call.arguments;
        mixins.set(target.name, bases.elements.map((base) => base.name));
      } else if(call?.callee?.object?.name === 'Object' && memberName(call.callee) === 'assign') {
        const [target, ...sources] = call.arguments;
        if(memberName(target) === 'prototype') mixins.set(target.object.name, sources.map((source) => source.name));
      }
    }
    modules.set(file, result);
    return result;
  }

  function resolve(module, name) {
    const entry = module.imports.get(name);
    if(!entry) return {module, name};
    const file = resolveImport(entry.source, module.file);
    if(!file) throw new Error(`Fix the import of ${name} from ${entry.source} in ${module.file}`);
    return {module: indexModule(file), name: entry.name};
  }

  function classMethods({module, name}) {
    const info = module.classes.get(name);
    if(!info) throw new Error(`Fix the manager import or declare class ${name} in ${module.file}`);
    if(info.all) return info.all;
    const methods = new Set(info.methods);
    if(info.parent) {
      for(const method of classMethods(resolve(module, info.parent))) methods.add(method);
    }
    for(const mixin of module.mixins.get(name) ?? []) {
      const base = resolve(module, mixin);
      const object = base.module.constants.get(base.name);
      if(object) {
        for(const prop of object.properties) {
          if(prop.type === 'ObjectMethod' || isFunction(prop.value)) methods.add(getPropKey(prop));
        }
      } else {
        const mixinClass = base.module.classes.get(base.name);
        if(!mixinClass) throw new Error(`Fix the mixin import or declare class ${base.name} in ${base.module.file}`);
        for(const method of mixinClass.methods) methods.add(method);
      }
    }
    info.all = methods;
    return methods;
  }

  const factory = indexModule(MANAGER_FACTORY);
  const owner = indexModule('src/lib/appManagers/appManagersManager.js');
  const managers = new Map([
    ['appStateManager', resolve(owner, 'AppStateManager')],
    ['appStoragesManager', resolve(owner, 'AppStoragesManager')]
  ]);
  walk(factory.managerFactory, (node) => {
    if(node.type !== 'VariableDeclarator' || node.id.name !== 'managers') return;
    for(const prop of node.init.properties) {
      if(prop.value.type === 'NewExpression') managers.set(getPropKey(prop), resolve(factory, prop.value.callee.name));
    }
  });

  return {managers, indexModule, resolve, classMethods};
}
