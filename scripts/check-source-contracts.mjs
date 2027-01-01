import {globSync, readFileSync} from 'node:fs';
import {deepStrictEqual} from 'node:assert';
import {babelParse, parse} from '@vue/compiler-sfc';
import {MODEL_CONTRACT} from '../src/backend/model/contract.js';
import {loadParser, memberName, parseSource, ROOT, walk} from './api-registry/extractor.mjs';
import {getPropKey, loadDomainContracts, unwrapFreeze} from './backend-boundary/contract.mjs';
import {resolveImport} from './check-worker-boundary.mjs';

const read = (file) => readFileSync(file, 'utf8');

function checkModelDocs() {
  const docs = read('docs/backend-model.md');
  const documented = new Set([...docs.matchAll(/`backend\.model\.(\w+\.\w+)`/g)].map((match) => match[1]));
  const methods = new Set(Object.entries(MODEL_CONTRACT).flatMap(([domain, names]) =>
    names.map((name) => `${domain}.${name}`)));
  deepStrictEqual(documented, methods, 'Document the current backend model methods in docs/backend-model.md');
}

function checkTokenDefinitions() {
  const definitions = ['tokens', 'colorTokens', 'percentageTokens']
  .map((name) => read(`src/scss/components/_${name}.scss`)).join('\n');
  const defined = new Set([...definitions.matchAll(/(--ds-[a-z0-9-]+)\s*:/g)].map((match) => match[1]));
  for(const name of ['check-design-tokens', 'designTokenColors', 'designTokenScales']) {
    for(const [, token] of read(`scripts/${name}.mjs`).matchAll(/var\((--ds-[a-z0-9-]+)\)/g)) {
      if(!defined.has(token)) throw new Error(`${name} emits ${token}. Define it in the shared token sheets.`);
    }
  }
}

function checkManifests() {
  for(const file of ['public/site.webmanifest', 'public/site_apple.webmanifest']) {
    const {id, scope, start_url, scope_extensions, name, short_name} = JSON.parse(read(file));
    deepStrictEqual({id, scope, start_url}, {id: './', scope: './', start_url: './'}, `Keep ${file} installable at its base path`);
    deepStrictEqual(scope_extensions, ['https://t.me', 'https://telegram.me'].map((origin) => ({type: 'origin', origin})),
      `Keep Telegram link handling consistent in ${file}`);
    deepStrictEqual([name, short_name], ['Ugram', 'Ugram'], `Use the app name in ${file}`);
  }
}

function checkTelegramBindings() {
  const parser = loadParser();
  const modules = new Map();

  function isFunction(node) {
    return node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression';
  }

  function indexModule(file) {
    if(modules.has(file)) return modules.get(file);
    const {program} = parseSource(read(file), file, parser);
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

  const factory = indexModule('src/lib/appManagers/createManagers.js');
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

  const telegram = indexModule('src/backends/telegram/index.js');
  const registry = telegram.constants.get('TELEGRAM_SERVICE_BINDINGS');
  const services = new Map(registry.properties.map((prop) => [getPropKey(prop), resolve(telegram, prop.value.name)]));
  const {domains} = loadDomainContracts(ROOT, parser);
  const errors = [];
  for(const [domain, contract] of domains) {
    const service = services.get(domain);
    const bindings = service?.module.constants.get(service.name);
    if(bindings?.type !== 'ObjectExpression') {
      errors.push(`Declare the ${domain} bindings in TELEGRAM_SERVICE_BINDINGS`);
      continue;
    }
    for(const prop of bindings.properties) {
      const method = getPropKey(prop);
      const location = `${service.module.file}:${prop.loc.start.line}`;
      if(!contract.allMembers.has(method)) {
        errors.push(`${location} Fix the unknown binding ${domain}.${method} to match the backend contract`);
      }
      const [manager, target] = prop.value.elements ?? [];
      if(manager?.type !== 'StringLiteral' || target?.type !== 'StringLiteral') {
        errors.push(`${location} Specify the manager and method names in the ${domain}.${method} binding`);
        continue;
      }
      const name = manager.value;
      const entry = managers.get(name);
      if(!entry) {
        errors.push(`${location} Fix the ${domain}.${method} binding to use a manager registered in ${factory.file}`);
      } else if(!classMethods(entry).has(target.value)) {
        errors.push(`${location} Fix the ${domain}.${method} binding or implement ` +
          `${name}.${target.value} on ${entry.name}`);
      }
    }
  }
  if(errors.length) throw new Error(errors.join('\n'));
}

function checkVue() {
  const factories = new Set(['createApp', 'createVaporApp', 'vaporInteropPlugin']);
  const files = globSync('src/**/*.{js,vue}', {
    exclude: ['src/vendor/**', 'src/**/tests/**', '**/*.test.js', 'src/vue/bootstrap.js']
  });
  for(const file of files) {
    let source = read(file);
    if(file.endsWith('.vue')) {
      const {descriptor, errors} = parse(source, {filename: file});
      if(errors.length) throw errors[0];
      if(!descriptor.scriptSetup || /\$(slots\b|attrs\b|emit\s*\()/.test(descriptor.template?.content)) {
        throw new Error(`${file} must use script setup and declare slots, attributes and emits for Vapor`);
      }
      source = [descriptor.script?.content, descriptor.scriptSetup.content].join('\n');
    }
    if(!/create(Vapor)?App|vaporInteropPlugin/.test(source)) continue;
    const {program} = babelParse(source, {sourceType: 'module'});
    for(const node of program.body) {
      if(node.type !== 'ImportDeclaration' || !/^vue(\/|$)/.test(node.source.value)) continue;
      if(node.specifiers.some(({imported}) => factories.has(imported?.name))) {
        throw new Error(`Mount ${file} through src/vue/bootstrap.js so Vue regions share one interop policy`);
      }
    }
  }
}

console.time('Telegram bindings');
checkTelegramBindings();
console.timeEnd('Telegram bindings');
checkModelDocs();
checkTokenDefinitions();
checkManifests();
checkVue();
