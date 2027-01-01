import {globSync, readFileSync} from 'node:fs';
import {deepStrictEqual} from 'node:assert';
import {babelParse, parse} from '@vue/compiler-sfc';
import {MODEL_CONTRACT} from '../src/backend/model/contract.js';
import {loadParser, ROOT} from './api-registry/extractor.mjs';
import {loadManagers, MANAGER_FACTORY} from './api-registry/managers.mjs';
import {getPropKey, loadDomainContracts} from './backend-boundary/contract.mjs';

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
  const {managers, indexModule, resolve, classMethods} = loadManagers(parser);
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
        errors.push(`${location} Fix the ${domain}.${method} binding to use a manager registered in ${MANAGER_FACTORY}`);
      } else if(!classMethods(entry).has(target.value)) {
        errors.push(`${location} Fix the ${domain}.${method} binding or implement ` +
          `${name}.${target.value} on ${entry.name}`);
      }
    }
  }
  if(errors.length) throw new Error(errors.join('\n'));
}

function checkSourceBoundaries() {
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
    if(/\bcaches\s*\.\s*open\s*\(/.test(source) &&
      !['src/lib/serviceWorker/cache.js', 'src/lib/files/mediaStore.js'].includes(file)) {
      throw new Error(`${file} must store content through the media store. Only build assets belong in CacheStorage.`);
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
checkSourceBoundaries();
