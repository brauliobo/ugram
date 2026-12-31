import {existsSync, readFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {loadParser, ROOT} from '../api-registry/extractor.mjs';

const schemaCache = new Map();

function parseFile(absPath, parser) {
  const source = readFileSync(absPath, 'utf8');
  return parser.parse(source, {
    sourceType: 'module',
    plugins: ['importAttributes', 'objectRestSpread', 'optionalChaining']
  });
}

function unwrapFreeze(node) {
  if(
    node?.type === 'CallExpression' &&
    node.callee?.type === 'MemberExpression' &&
    !node.callee.computed &&
    node.callee.object?.type === 'Identifier' &&
    node.callee.object.name === 'Object' &&
    node.callee.property?.type === 'Identifier' &&
    node.callee.property.name === 'freeze' &&
    node.arguments.length >= 1
  ) {
    return node.arguments[0];
  }
  return node;
}

function getStringValue(node) {
  if(node?.type === 'StringLiteral') return node.value;
  if(node?.type === 'Literal' && typeof node.value === 'string') return node.value;
  return null;
}

function getPropKey(prop) {
  if(!prop || (prop.type !== 'ObjectProperty' && prop.type !== 'Property' && prop.type !== 'ObjectMethod')) {
    return null;
  }
  if(!prop.computed && prop.key?.type === 'Identifier') return prop.key.name;
  return getStringValue(prop.key);
}

function extractStringArray(node) {
  const target = unwrapFreeze(node);
  if(target?.type !== 'ArrayExpression') return [];
  const out = [];
  for(const el of target.elements) {
    const val = getStringValue(el);
    if(val !== null) out.push(val);
  }
  return out;
}

function collectExportedConstInits(ast) {
  const exportsMap = new Map();
  for(const stmt of ast.program.body) {
    const decl = stmt.type === 'ExportNamedDeclaration' ? stmt.declaration : stmt;
    if(decl?.type === 'VariableDeclaration') {
      for(const d of decl.declarations) {
        if(d.id?.type === 'Identifier' && d.init) {
          exportsMap.set(d.id.name, d.init);
        }
      }
    }
  }
  return exportsMap;
}

function collectImports(ast, fromFile) {
  const imports = new Map();
  const baseDir = dirname(fromFile);
  for(const stmt of ast.program.body) {
    if(stmt.type !== 'ImportDeclaration') continue;
    const spec = getStringValue(stmt.source);
    if(!spec || !spec.startsWith('.')) continue;
    let resolved = resolve(baseDir, spec);
    if(!existsSync(resolved) && existsSync(`${resolved}.js`)) {
      resolved = `${resolved}.js`;
    }
    for(const specifier of stmt.specifiers) {
      if(specifier.type === 'ImportSpecifier' && specifier.local?.type === 'Identifier') {
        const importedName = specifier.imported?.type === 'Identifier' ?
          specifier.imported.name :
          getStringValue(specifier.imported);
        imports.set(specifier.local.name, {file: resolved, importedName});
      }
    }
  }
  return imports;
}

function unwrapContractCall(node) {
  const unwrapped = unwrapFreeze(node);
  if(
    unwrapped?.type === 'CallExpression' &&
    unwrapped.callee?.type === 'Identifier' &&
    unwrapped.callee.name === 'defineDomainContract' &&
    unwrapped.arguments.length >= 1
  ) {
    return unwrapped.arguments[0];
  }
  return unwrapped;
}

function loadDomainContracts(root, parser) {
  const indexPath = join(root, 'src', 'backend', 'contract', 'index.js');
  const ast = parseFile(indexPath, parser);
  const imports = collectImports(ast, indexPath);
  const consts = collectExportedConstInits(ast);

  const domains = new Map();
  const capabilities = new Set(extractStringArray(consts.get('BACKEND_CAPABILITIES')));
  const contractObj = unwrapFreeze(consts.get('BACKEND_CONTRACT'));
  if(contractObj?.type === 'ObjectExpression') {
    for(const prop of contractObj.properties) {
      const domainName = getPropKey(prop);
      if(!domainName || prop.value?.type !== 'Identifier') continue;
      const imp = imports.get(prop.value.name);
      if(!imp || !existsSync(imp.file)) continue;

      const domainAst = parseFile(imp.file, parser);
      const domainConsts = collectExportedConstInits(domainAst);
      const domainObj = unwrapContractCall(domainConsts.get(imp.importedName));
      const methods = new Set();
      const peeks = new Set();
      const queries = new Set();

      if(domainObj?.type === 'ObjectExpression') {
        for(const dProp of domainObj.properties) {
          const k = getPropKey(dProp);
          if(k === 'methods') {
            const val = unwrapFreeze(dProp.value);
            if(val?.type === 'ArrayExpression') {
              for(const m of extractStringArray(val)) methods.add(m);
            } else if(val?.type === 'ObjectExpression') {
              for(const mProp of val.properties) {
                const mName = getPropKey(mProp);
                if(!mName) continue;
                const call = mProp.value;
                const kindFn = call?.type === 'CallExpression' && call.callee?.type === 'Identifier' ? call.callee.name : null;
                if(kindFn === 'query') queries.add(mName);
                if(kindFn === 'peek') peeks.add(mName);
                else methods.add(mName);
                // Collect feature name into capabilities
                const arg0 = call?.type === 'CallExpression' ? call.arguments[0] : null;
                if(arg0?.type === 'ObjectExpression') {
                  for(const fProp of arg0.properties) {
                    if(getPropKey(fProp) === 'feature') {
                      const feat = getStringValue(fProp.value);
                      if(feat) capabilities.add(feat);
                    }
                  }
                }
              }
            }
          } else if(k === 'peeks') {
            for(const p of extractStringArray(dProp.value)) peeks.add(p);
          } else if(k === 'capability') {
            const cap = getStringValue(dProp.value);
            if(cap) capabilities.add(cap);
          }
        }
      }

      domains.set(domainName, {
        methods,
        peeks,
        queries,
        allMembers: new Set([...methods, ...peeks])
      });
    }
  }

  return {domains, capabilities};
}

function loadModelContracts(root, parser) {
  const contractPath = join(root, 'src', 'backend', 'model', 'contract.js');
  const modelDomains = new Map();
  if(!existsSync(contractPath)) return modelDomains;

  const ast = parseFile(contractPath, parser);
  const imports = collectImports(ast, contractPath);
  const consts = collectExportedConstInits(ast);
  const importedArrays = new Map();

  for(const [localName, imp] of imports.entries()) {
    if(!existsSync(imp.file)) continue;
    const impAst = parseFile(imp.file, parser);
    const impConsts = collectExportedConstInits(impAst);
    const init = impConsts.get(imp.importedName);
    if(init) {
      importedArrays.set(localName, extractStringArray(init));
    }
  }

  const modelObj = unwrapFreeze(consts.get('MODEL_CONTRACT'));
  if(modelObj?.type === 'ObjectExpression') {
    for(const prop of modelObj.properties) {
      const domainName = getPropKey(prop);
      if(!domainName) continue;
      let fns = [];
      if(prop.value?.type === 'Identifier' && importedArrays.has(prop.value.name)) {
        fns = importedArrays.get(prop.value.name);
      } else {
        fns = extractStringArray(prop.value);
      }
      modelDomains.set(domainName, new Set(fns));
    }
  }

  return modelDomains;
}

function loadConstantsKeys(root, parser) {
  const constantsPath = join(root, 'src', 'backend', 'constants.js');
  const keys = new Set();
  if(!existsSync(constantsPath)) return keys;
  const ast = parseFile(constantsPath, parser);
  const consts = collectExportedConstInits(ast);
  for(const key of extractStringArray(consts.get('BACKEND_PROVIDER_CONSTANT_KEYS'))) {
    keys.add(key);
  }
  const featureObj = extractObjectKeys(consts.get('BACKEND_PROVIDER_CONSTANT_FEATURES'));
  if(featureObj) {
    for(const key of featureObj) keys.add(key);
  }
  return keys;
}

function collectReturnedObjectKeys(node, out) {
  if(!node || typeof node !== 'object') return;
  if(node.type === 'ReturnStatement' && node.argument?.type === 'ObjectExpression') {
    for(const prop of node.argument.properties) {
      const key = getPropKey(prop);
      if(key) out.add(key);
    }
  }
  for(const [k, v] of Object.entries(node)) {
    if(k === 'loc' || k === 'start' || k === 'end') continue;
    if(Array.isArray(v)) {
      for(const child of v) collectReturnedObjectKeys(child, out);
    } else if(v && typeof v === 'object') {
      collectReturnedObjectKeys(v, out);
    }
  }
}

function loadEventsMethods(root, parser) {
  const methods = new Set();

  const eventsContractPath = join(root, 'src', 'backend', 'contract', 'events.js');
  if(existsSync(eventsContractPath)) {
    const ast = parseFile(eventsContractPath, parser);
    const consts = collectExportedConstInits(ast);
    for(const m of extractStringArray(consts.get('BACKEND_EVENT_METHODS'))) {
      methods.add(m);
    }
  }

  const registryPath = join(root, 'src', 'backend', 'registry.js');
  if(existsSync(registryPath)) {
    const ast = parseFile(registryPath, parser);
    const walkNode = (node) => {
      if(!node || typeof node !== 'object') return;
      if(node.type === 'ForOfStatement' && node.right?.type === 'ArrayExpression') {
        const vals = extractStringArray(node.right);
        if(vals.includes('addEventListener') && vals.includes('removeEventListener')) {
          for(const m of vals) methods.add(m);
        }
      }
      for(const [k, v] of Object.entries(node)) {
        if(k === 'loc' || k === 'start' || k === 'end') continue;
        if(Array.isArray(v)) {
          for(const child of v) walkNode(child);
        } else if(v && typeof v === 'object') {
          walkNode(v);
        }
      }
    };
    walkNode(ast);
  }

  const tgEventsPath = join(root, 'src', 'backends', 'telegram', 'events.js');
  if(existsSync(tgEventsPath)) {
    const ast = parseFile(tgEventsPath, parser);
    for(const stmt of ast.program.body) {
      const decl = stmt.type === 'ExportNamedDeclaration' ? stmt.declaration : stmt;
      if(decl?.type === 'FunctionDeclaration' && decl.id?.name === 'createTelegramEvents') {
        collectReturnedObjectKeys(decl.body, methods);
      }
    }
  }

  return methods;
}

function extractObjectKeys(node) {
  const target = unwrapFreeze(node);
  if(target?.type !== 'ObjectExpression') return null;
  const keys = new Set();
  for(const prop of target.properties) {
    const key = getPropKey(prop);
    if(key !== null) keys.add(key);
  }
  return keys;
}

function loadExportedEnumsFromFile(absPath, parser, allowedNames = null) {
  const enums = new Map();
  if(!existsSync(absPath)) return enums;
  const ast = parseFile(absPath, parser);
  const consts = collectExportedConstInits(ast);
  for(const [name, init] of consts.entries()) {
    if(allowedNames && !allowedNames.has(name)) continue;
    const keys = extractObjectKeys(init);
    if(keys && keys.size > 0) {
      enums.set(name, keys);
    }
  }
  return enums;
}

function loadKindEnums(root, parser) {
  const sources = [
    {file: join(root, 'src', 'backend', 'model', 'kinds.js'), allowed: null},
    {file: join(root, 'src', 'backend', 'model', 'input.js'), allowed: null},
    {file: join(root, 'src', 'backend', 'constants.js'), allowed: null},
    {file: join(root, 'src', 'backend', 'contract', 'events.js'), allowed: new Set(['BACKEND_EVENTS'])},
    {file: join(root, 'src', 'ui', 'uiEvents.js'), allowed: new Set(['UI_EVENTS'])}
  ];
  const byFile = new Map();
  const byName = new Map();
  for(const {file, allowed} of sources) {
    const enums = loadExportedEnumsFromFile(file, parser, allowed);
    byFile.set(file, enums);
    for(const [name, keys] of enums.entries()) {
      byName.set(name, {keys, sourceFile: file});
    }
  }
  return {byFile, byName};
}

function loadRuntimeMembers(root, parser) {
  const runtimePath = join(root, 'src', 'backend', 'runtime.js');
  const rootMembers = new Map();
  const viewMembers = new Map();
  const ackViewMembers = new Map();
  if(!existsSync(runtimePath)) {
    return {rootMembers, viewMembers, ackViewMembers};
  }

  const ast = parseFile(runtimePath, parser);
  const classifyProp = (prop) => {
    const name = getPropKey(prop);
    if(!name) return null;
    if(prop.type === 'ObjectMethod') {
      return {name, kind: prop.kind === 'get' ? 'getter' : 'method'};
    }
    if(prop.type === 'ObjectProperty' || prop.type === 'Property') {
      const val = prop.value;
      if(val?.type === 'FunctionExpression' || val?.type === 'ArrowFunctionExpression') {
        return {name, kind: 'method'};
      }
      if(val?.type === 'Identifier' && (name === 'for' || name === 'forAccount')) {
        return {name, kind: 'method'};
      }
      return {name, kind: 'value'};
    }
    return null;
  };

  const consts = collectExportedConstInits(ast);
  const backendObj = unwrapFreeze(consts.get('backend'));
  if(backendObj?.type === 'ObjectExpression') {
    for(const prop of backendObj.properties) {
      const info = classifyProp(prop);
      if(info) rootMembers.set(info.name, info.kind);
    }
  }

  // Extract view object inside buildProviderView (or createBackendView)
  const walkNode = (node) => {
    if(!node || typeof node !== 'object') return;
    if(
      node.type === 'VariableDeclarator' &&
      node.id?.type === 'Identifier' &&
      node.id.name === 'view' &&
      node.init?.type === 'ObjectExpression'
    ) {
      for(const prop of node.init.properties) {
        const info = classifyProp(prop);
        if(info) {
          viewMembers.set(info.name, info.kind);
          ackViewMembers.set(info.name, info.kind);
        }
      }
    }
    if(
      node.type === 'CallExpression' &&
      node.callee?.type === 'MemberExpression' &&
      node.callee.object?.name === 'Object' &&
      node.callee.property?.name === 'defineProperty' &&
      node.arguments[0]?.type === 'Identifier' &&
      node.arguments[0].name === 'view'
    ) {
      const propName = getStringValue(node.arguments[1]);
      if(propName) {
        viewMembers.set(propName, 'getter');
        if(propName !== 'acknowledged') ackViewMembers.set(propName, 'getter');
      }
    }
    for(const [k, v] of Object.entries(node)) {
      if(k === 'loc' || k === 'start' || k === 'end') continue;
      if(Array.isArray(v)) {
        for(const child of v) walkNode(child);
      } else if(v && typeof v === 'object') {
        walkNode(v);
      }
    }
  };
  walkNode(ast);

  return {rootMembers, viewMembers, ackViewMembers};
}

export function loadBackendSchema(root = ROOT, parser = loadParser(root)) {
  const key = resolve(root);
  if(schemaCache.has(key)) {
    return schemaCache.get(key);
  }

  const {domains, capabilities} = loadDomainContracts(key, parser);
  const modelDomains = loadModelContracts(key, parser);
  const constants = loadConstantsKeys(key, parser);
  const eventsMethods = loadEventsMethods(key, parser);
  const kindEnums = loadKindEnums(key, parser);
  const runtimeMembers = loadRuntimeMembers(key, parser);

  const schema = Object.freeze({
    domains,
    capabilities,
    modelDomains,
    constants,
    eventsMethods,
    kindEnums,
    runtimeMembers
  });
  schemaCache.set(key, schema);
  return schema;
}

export function clearBackendSchemaCache() {
  schemaCache.clear();
}
