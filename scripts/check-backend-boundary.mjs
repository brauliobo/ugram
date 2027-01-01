#!/usr/bin/env node

import {providerRoot} from '../src/startup/provider.mjs';
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {extname, join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {listProductionFiles, loadParser, relativePosix, ROOT} from './api-registry/extractor.mjs';
import {evaluateBaseline as compareCounts, writeBaseline} from './lib/baseline.mjs';
import {readSubmodulePaths} from './lib/submodules.mjs';
import {loadBackendSchema} from './backend-boundary/contract.mjs';
import {analyzeBackendMembersInAst, scanVueTemplateBackendMembers} from './backend-boundary/memberChecker.mjs';
import {analyzeKindEnumsInAst, scanVueTemplateKindEnums} from './backend-boundary/kindChecker.mjs';
import {createFieldNameVisitor, loadTlFieldNames, templateFieldNames} from './backend-boundary/fieldNames.mjs';
import {createRequestVisitor} from './backend-boundary/requests.mjs';
import {createRightNameVisitor, templateRightNames} from './backend-boundary/rightNames.mjs';
import {createConstructorNameVisitor, loadTlConstructorNames, templateConstructorNames} from './backend-boundary/constructorNames.mjs';
import {createLayerCheck, isLayerSource, moduleSpecifier, sourceLayer, styleImports} from './backend-boundary/layers.mjs';
import {discoverWorkerEntries, extractImportSpecifiers, resolveImport} from './check-worker-boundary.mjs';

const LAYER_BASELINE = join(ROOT, 'scripts', 'backend-boundary', 'layer-baseline.json');
export const BASELINE_PATH = join(ROOT, 'scripts', 'backend-boundary-baseline.json');
export const COMPOSITION_ROOT = 'src/backend/composition.js';

export const MANAGER_NAMES = new Set([
  'appPeersManager', 'appChatsManager', 'appCommunitiesManager', 'appDocsManager',
  'appPhotosManager', 'appPollsManager', 'appUsersManager', 'appWebPagesManager',
  'appDraftsManager', 'appProfileManager', 'appNotificationsManager', 'apiUpdatesManager',
  'appAvatarsManager', 'appGroupCallsManager', 'appCallsManager', 'appReactionsManager',
  'appMessagesManager', 'appSecretChatsManager', 'appMessagesIdsManager', 'appPrivacyManager',
  'appInlineBotsManager', 'appStickersManager', 'appLangPackManager', 'referencesStorage',
  'appEmojiManager', 'filtersStorage', 'dialogsStorage', 'apiManager',
  'cryptoWorker', 'passwordManager', 'apiFileManager', 'peersStorage',
  'thumbsStorage', 'networkerFactory', 'authorizer',
  'dcConfigurator', 'timeManager', 'appStoragesManager', 'appStateManager',
  'appWebDocsManager', 'appPaymentsManager', 'appAttachMenuBotsManager', 'appSeamlessLoginManager',
  'appThemesManager', 'appUsernamesManager', 'appChatInvitesManager', 'appStoriesManager',
  'appBotsManager', 'appExportManager', 'appSpellcheckManager', 'appBoostsManager',
  'appStatisticsManager', 'appBusinessManager', 'appTranslationsManager', 'appGifsManager',
  'appGiftsManager', 'appGamesManager', 'monoforumDialogsStorage', 'appPromoManager',
  'appAccountManager', 'appPassportManager', 'aiTonesManager', 'appUgramManager'
]);

export const RULE_GUIDANCE = Object.freeze({
  ui_rpc_error: 'Map RPC failures in the provider and compare backend.model.error.kind(error) with BackendErrorKind.',
  ui_request_flag: 'Expose a neutral option in the domain contract and translate it to a request flag in the provider.',
  ui_manager_access: 'Extend the domain contract in src/backend/contract/<domain>.js and map it in src/backends/telegram/services/<domain>.js, then call backend.<domain>.<method>() via @backend.',
  ui_api_manager_proxy_import: 'Do not import apiManagerProxy in UI code. Add an explicit synchronous peek* or async method to the @backend contract instead.',
  ui_app_managers_import: 'Do not import @appManagers in UI code. Expose the needed domain operation or neutral helper through @backend instead.',
  ui_mtproto_import: 'Do not import @lib/mtproto in UI code. Hide protocol details behind the @backend contract and provider services.',
  ui_layer_import: 'Do not import @layer in UI code. Use neutral domain shapes from @backend instead of raw TL types.',
  ui_root_scope_events: 'Do not subscribe to or dispatch raw rootScope events from UI code. Extend the neutral @backend event contract instead.',
  ui_tl_constructor_literal: 'Do not branch on or construct raw TL `_` constructor literals in UI code. Extend the neutral @backend domain model instead.',
  ui_tl_constructor_name: 'Do not use raw Telegram constructor names as plain strings in UI code. Use Kind constants from @backend/model instead.',
  ui_tl_discriminator_read: 'Do not read the raw TL `_` discriminator property in UI code (`x._`, `x[\'_\']`, `{_: t} = x`, `\'_\' in x`). Use backend.model.* kind/predicate helpers instead.',
  ui_tl_field_access: 'Do not read raw TL fields (.pFlags, .access_hash, .file_reference) in UI code. Extend the neutral @backend domain model instead.',
  ui_tl_field_name: 'Do not read, destructure or pass Telegram fields (names of src/scripts/out/schema.json) in UI code. Extend the neutral model (src/backend/model) or a service contract (src/backend/contract) and ask for what you need by meaning.',
  ui_tl_right_name: 'Do not use raw Telegram right flag names in UI code. Use ChatRight / BusinessBotRight constants from @backend/model instead.',
  backend_imports_ui: 'Backend code under src/backend/, src/backends/, and backend modules in src/lib/ must never import UI modules (components, vue, pages, stores, hooks). Invert the dependency via callbacks or events.',
  backend_contract_imports_provider: `Only the single composition root (${COMPOSITION_ROOT}) may import from src/backends/*. Keep src/backend/ provider-agnostic.`,
  backend_unknown_member: 'Every backend.<domain>.<member>, backend.model.<domain>.<fn>, backend.events.*, backend.constants.*, and backend.supports() feature must exist in the contract/runtime, be statically checkable (no computed access), and methods must be called or passed as functions.',
  backend_unawaited_query: 'A backend query returns a promise. Await it, or read the value synchronously through a peek* method of the contract.',
  backend_unknown_kind: 'Every member read on an enum exported from src/backend/model/{kinds,input}.js, src/backend/constants.js, BACKEND_EVENTS, or UI_EVENTS must exist; computed access requires checking the lookup result.',
  backend_memory_import: 'Non-test production files outside src/backends/memory/ must never import from src/backends/memory/. The memory provider is for tests only.',
  ui_backend_domain_alias: 'Do not store a whole backend domain in a variable or object. Call backend.<domain>.<method>() directly.',
  host_imports_provider_or_ui: 'Host plumbing under src/host/ must never import a backend provider (src/backends/*) or UI code.'
});

export const ZERO_BASELINE_RULES = new Set([
  'ui_request_flag',
  'ui_rpc_error',
  'backend_unknown_member',
  'backend_unawaited_query',
  'backend_unknown_kind',
  'backend_memory_import',
  'host_imports_provider_or_ui'
]);

export const RULES = Object.freeze(Object.keys(RULE_GUIDANCE));

const UI_DIR_PREFIXES = [
  'src/components/',
  'src/vue/',
  'src/pages/',
  'src/stores/',
  'src/hooks/',
  'src/helpers/'
];

const UI_LIB_PREFIXES = [
  'src/lib/appImManager/',
  'src/lib/appDialogsManager/',
  'src/lib/uiNotifications/',
  'src/lib/internalLinkProcessor/',
  'src/lib/calls/',
  'src/lib/richTextProcessor/',
  'src/lib/mediaPlayer/',
  'src/lib/lottie/',
  'src/lib/customEmoji/',
  'src/lib/export/'
];

const UI_EXACT_FILES = new Set([
  'src/index.js',
  'src/lib/appImManager.js',
  'src/lib/appDialogsManager.js',
  'src/lib/uiNotificationsManager.js',
  'src/lib/internalLink.js',
  'src/lib/internalLinkProcessor.js',
  'src/lib/appDownloadManager.js',
  'src/lib/chatBackgroundStore.js',
  'src/lib/langPack.js',
  'src/lib/singleInstance.js'
]);

const BACKEND_LIB_PREFIXES = [
  'src/lib/appManagers/',
  'src/lib/mtproto/',
  'src/lib/storages/',
  'src/lib/mainWorker/',
  'src/lib/apiManagerProxy/',
  'src/lib/accounts/',
  'src/lib/calls/',
  'src/ugram/appManagers/'
];

const BACKEND_LIB_EXACT_FILES = new Set([
  'src/lib/apiManagerProxy.js',
  'src/lib/webPushApiManager.js'
]);

const TL_FIELD_NAMES = new Set(['pFlags', 'access_hash', 'file_reference']);

function isHarnessOrFixturePath(rel) {
  return /(?:[Ee]2eHarness|[Ff]ixture)/.test(rel);
}

export function isBackendLibPath(rel) {
  return BACKEND_LIB_EXACT_FILES.has(rel) ||
    BACKEND_LIB_PREFIXES.some((prefix) => rel.startsWith(prefix));
}

export function isUiBoundaryPath(rel) {
  if(UI_EXACT_FILES.has(rel)) return true;
  if(rel.startsWith('src/ugram/')) {
    return !rel.startsWith('src/ugram/appManagers/') && rel !== 'src/ugram/storage/offlineSearch.js';
  }
  return UI_DIR_PREFIXES.some((prefix) => rel.startsWith(prefix)) ||
    UI_LIB_PREFIXES.some((prefix) => rel.startsWith(prefix));
}

function walk(node, visit, ancestors = []) {
  if(!node || typeof node !== 'object') return;
  if(node.type) visit(node, ancestors);
  const next = node.type ? [...ancestors, node] : ancestors;
  for(const [key, value] of Object.entries(node)) {
    if(key === 'loc' || key === 'start' || key === 'end' || key === 'tokens' || key === 'comments' || key === 'errors') {
      continue;
    }
    if(Array.isArray(value)) {
      for(const child of value) walk(child, visit, next);
    } else if(value && typeof value === 'object') {
      walk(value, visit, next);
    }
  }
}

function getMemberPropName(node) {
  if(!node || (node.type !== 'MemberExpression' && node.type !== 'OptionalMemberExpression')) return null;
  if(!node.computed && node.property?.type === 'Identifier') return node.property.name;
  if(node.computed && (node.property?.type === 'StringLiteral' || node.property?.type === 'Literal')) {
    return node.property.value;
  }
  return null;
}

function countNewlines(str) {
  let count = 0;
  for(let i = 0; i < str.length; ++i) {
    if(str.charCodeAt(i) === 10) ++count;
  }
  return count;
}

function extractScriptBlocks(source, file) {
  if(!file.endsWith('.vue')) return [{code: source, lineOffset: 0}];
  const blocks = [];
  for(const match of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) {
    const prefix = source.slice(0, match.index + match[0].indexOf('>') + 1);
    blocks.push({code: match[1], lineOffset: countNewlines(prefix)});
  }
  return blocks;
}

function extractTemplateBlocks(source, file) {
  if(!file.endsWith('.vue')) return [];
  const blocks = [];
  for(const match of source.matchAll(/<template\b([^>]*)>([\s\S]*?)<\/template>/g)) {
    const attrs = match[1] || '';
    const langMatch = attrs.match(/\blang=["']([^"']+)["']/);
    const prefix = source.slice(0, match.index + match[0].indexOf('>') + 1);
    blocks.push({
      code: match[2],
      lang: langMatch ? langMatch[1].toLowerCase() : 'html',
      lineOffset: countNewlines(prefix)
    });
  }
  return blocks;
}

function scanVueTemplate(template, file, findings, fieldNames, constructorNames) {
  const lines = template.code.split('\n');
  let inHtmlComment = false;
  for(let i = 0; i < lines.length; ++i) {
    let line = lines[i];
    if(template.lang === 'pug') {
      const trimmed = line.trim();
      if(trimmed.startsWith('//')) continue;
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
    for(const match of line.matchAll(/\bmanagers\b/g)) {
      findings.push({rule: 'ui_manager_access', file, line: lineNum, detail: `template:${match[0]}`});
    }
    for(const match of line.matchAll(/\b(app[A-Z][a-zA-Z0-9_]*Manager|dialogsStorage|filtersStorage|peersStorage|thumbsStorage|referencesStorage|monoforumDialogsStorage|apiFileManager|apiUpdatesManager|passwordManager|cryptoWorker|networkerFactory|aiTonesManager)\b/g)) {
      if(MANAGER_NAMES.has(match[1])) {
        findings.push({rule: 'ui_manager_access', file, line: lineNum, detail: `template:${match[1]}`});
      }
    }
    for(const match of line.matchAll(/\._\s*[!=]==?\s*['"][^'"]+['"]|\{\s*_\s*:\s*['"][^'"]+['"]/g)) {
      findings.push({rule: 'ui_tl_constructor_literal', file, line: lineNum, detail: `template:${match[0].slice(0, 50)}`});
    }
    for(const match of line.matchAll(/\??\.(pFlags|access_hash|file_reference)\b/g)) {
      findings.push({rule: 'ui_tl_field_access', file, line: lineNum, detail: `template:.${match[1]}`});
    }
    if(!isHarnessOrFixturePath(file)) {
      for(const name of templateFieldNames(line, fieldNames)) {
        findings.push({rule: 'ui_tl_field_name', file, line: lineNum, detail: `template:${name}`});
      }
      for(const rightName of templateRightNames(line)) {
        findings.push({rule: 'ui_tl_right_name', file, line: lineNum, detail: `template:${rightName}`});
      }
      for(const name of templateConstructorNames(line, constructorNames)) {
        findings.push({rule: 'ui_tl_constructor_name', file, line: lineNum, detail: `template:${name}`});
      }
      for(const match of line.matchAll(/(?<=[A-Za-z0-9_$)\]])\s*(?:\??\._(?![A-Za-z0-9_$])|\??\.\s*\[\s*['"]_['"]\s*\]|\[\s*['"]_['"]\s*\])/g)) {
        findings.push({rule: 'ui_tl_discriminator_read', file, line: lineNum, detail: `template:${match[0].trim()}`});
      }
      for(const match of line.matchAll(/['"]_['"]\s+in\b/g)) {
        findings.push({rule: 'ui_tl_discriminator_read', file, line: lineNum, detail: `template:${match[0]}`});
      }
    }
  }
}

function parseCode(code, file, parser) {
  if(!code.trim()) return null;
  const plugins = [
    'jsx',
    'importAttributes',
    'decorators-legacy',
    'classProperties',
    'objectRestSpread',
    'optionalChaining',
    'topLevelAwait'
  ];
  if(/\.tsx?$/.test(file)) plugins.push('typescript');
  return parser.parse(code, {
    sourceType: 'unambiguous',
    allowAwaitOutsideFunction: true,
    allowReturnOutsideFunction: true,
    errorRecovery: false,
    plugins
  });
}

function isUiImportSpecifier(spec) {
  return spec.startsWith('@components/') ||
    spec === '@components' ||
    spec.startsWith('@stores/') ||
    spec.startsWith('@hooks/') ||
    spec.startsWith('@/vue/') ||
    spec.startsWith('@/pages/') ||
    /(?:^|\/)(?:components|vue|pages|stores|hooks)(?:\/|$)/.test(spec);
}

function isMemoryBackendImportSpecifier(spec) {
  spec = spec.replace(/^@provider(?=\/|$)/, providerRoot);
  return spec === '@/backends/memory' ||
    spec.startsWith('@/backends/memory/') ||
    /(?:^|\/)backends\/memory(?:\/|$|\.)/.test(spec);
}

function isHostUiTarget(spec, resolved) {
  if(isUiImportSpecifier(spec) || spec === '@/ui' || spec.startsWith('@/ui/')) {
    return true;
  }
  if(!resolved) {
    return false;
  }
  if(resolved.startsWith('src/ui/') || UI_EXACT_FILES.has(resolved)) {
    return true;
  }
  if(UI_DIR_PREFIXES.some((prefix) => prefix !== 'src/helpers/' && resolved.startsWith(prefix))) {
    return true;
  }
  if(UI_LIB_PREFIXES.some((prefix) => resolved.startsWith(prefix))) {
    return true;
  }
  if(resolved.startsWith('src/ugram/')) {
    return !resolved.startsWith('src/ugram/platform/') &&
      resolved !== 'src/ugram/platform.js' &&
      !resolved.startsWith('src/ugram/appManagers/') &&
      resolved !== 'src/ugram/storage/offlineSearch.js';
  }
  return false;
}
function isProviderImportSpecifier(spec) {
  return spec === '@provider' || spec.startsWith('@provider/') || spec.startsWith('@/backends/') ||
    spec.startsWith('../backends/') ||
    spec.startsWith('./backends/') ||
    /(?:^|\/)backends\//.test(spec);
}

function isUnderscoreMember(n) {
  return (n?.type === 'MemberExpression' || n?.type === 'OptionalMemberExpression') &&
    !n.computed &&
    n.property?.type === 'Identifier' &&
    n.property.name === '_';
}

function isStringLiteralNode(n) {
  return n?.type === 'StringLiteral' || (n?.type === 'Literal' && typeof n.value === 'string');
}

function isTlPredicateExpression(node) {
  if(node.type !== 'BinaryExpression') return false;
  if(node.operator !== '===' && node.operator !== '!==' && node.operator !== '==' && node.operator !== '!=') {
    return false;
  }
  return (isUnderscoreMember(node.left) && isStringLiteralNode(node.right)) ||
    (isUnderscoreMember(node.right) && isStringLiteralNode(node.left));
}

function getObjectPropKeyName(prop) {
  if(!prop || (prop.type !== 'ObjectProperty' && prop.type !== 'Property')) return null;
  if(!prop.computed && prop.key?.type === 'Identifier') return prop.key.name;
  if(isStringLiteralNode(prop.key)) return prop.key.value;
  return null;
}

export function analyzeSource(source, file, parser = loadParser(ROOT), schema = loadBackendSchema(ROOT, parser), options = {}) {
  const {root = ROOT, kindOnly = false} = options;
  const findings = [];
  const isUi = !kindOnly && isUiBoundaryPath(file);
  const checkRequests = sourceLayer(file) === 'ui' && !isHarnessOrFixturePath(file);
  const isBackendContract = !kindOnly && file.startsWith('src/backend/');
  const isBackendProvider = !kindOnly && file.startsWith('src/backends/');
  const isBackendLib = !kindOnly && isBackendLibPath(file);
  const isHost = !kindOnly && file.startsWith('src/host/');
  const checkBackendMembers = !kindOnly && !isBackendContract && !isBackendProvider;

  const topLevelBackendBindings = new Map();
  const topLevelKindBindings = new Map();
  const scriptBlocks = extractScriptBlocks(source, file);
  for(const {code, lineOffset} of scriptBlocks) {
    let ast;
    try {
      ast = parseCode(code, file, parser);
    } catch(err) {
      throw new Error(`Failed to parse ${file}: ${err.message}`);
    }
    if(!ast) continue;

    const kindBindings = analyzeKindEnumsInAst(ast, {file, lineOffset, root, schema, findings});
    for(const [name, ref] of kindBindings.entries()) {
      topLevelKindBindings.set(name, ref);
    }

    if(kindOnly) continue;

    if(checkBackendMembers) {
      const bindings = analyzeBackendMembersInAst(ast, {file, lineOffset, isUi, schema, findings});
      for(const [name, ref] of bindings.entries()) {
        topLevelBackendBindings.set(name, ref);
      }
    }

    if(!options.checkLayer && !checkRequests && !isUi && !isBackendContract && !isBackendProvider && !isBackendLib && !isHost) {
      continue;
    }

    const push = (rule, node, detail) => {
      const line = (node?.loc?.start?.line || 1) + lineOffset;
      findings.push({rule, file, line, detail});
    };

    const checkImportSpecifier = (spec, node) => {
      if(typeof spec !== 'string') return;
      if(isUi) {
        if(spec === '@lib/apiManagerProxy' || spec.startsWith('@lib/apiManagerProxy/') || /(?:^|\/)apiManagerProxy(?:\.js)?$/.test(spec)) {
          push('ui_api_manager_proxy_import', node, spec);
        }
        if(spec.startsWith('@appManagers/') || spec === '@appManagers' || spec.startsWith('@lib/appManagers/') || /(?:^|\/)appManagers\//.test(spec)) {
          push('ui_app_managers_import', node, spec);
        }
        if(spec.startsWith('@lib/mtproto/') || spec === '@lib/mtproto' || /(?:^|\/)mtproto\//.test(spec)) {
          push('ui_mtproto_import', node, spec);
        }
        if(spec === '@layer' || /(?:^|\/)layer(?:\.d\.ts)?$/.test(spec)) {
          push('ui_layer_import', node, spec);
        }
        if(spec === '@lib/getProxiedManagers' || /(?:^|\/)getProxiedManagers(?:\.js)?$/.test(spec) || spec === '@/vue/adapters/managers') {
          push('ui_manager_access', node, `import ${spec}`);
        }
      }
      if(isBackendContract || isBackendProvider || isBackendLib) {
        if(isUiImportSpecifier(spec)) {
          push('backend_imports_ui', node, spec);
        }
      }
      if(isBackendContract && file !== COMPOSITION_ROOT) {
        if(isProviderImportSpecifier(spec)) {
          push('backend_contract_imports_provider', node, spec);
        }
      }
      if(isHost) {
        const resolved = resolveImport(spec, file, root);
        if(isProviderImportSpecifier(spec) || resolved?.startsWith('src/backends/') || isHostUiTarget(spec, resolved)) {
          push('host_imports_provider_or_ui', node, spec);
        }
      }
      if(!file.startsWith('src/backends/memory/')) {
        if(isMemoryBackendImportSpecifier(spec)) {
          push('backend_memory_import', node, spec);
        }
      }
    };

    const visitRequests = checkRequests && createRequestVisitor(root, push);
    const visitFieldNames = isUi && !isHarnessOrFixturePath(file) &&
      createFieldNameVisitor(loadTlFieldNames(root, file), (node, detail) => push('ui_tl_field_name', node, detail));
    const visitRightNames = isUi && !isHarnessOrFixturePath(file) &&
      createRightNameVisitor((node, detail) => push('ui_tl_right_name', node, detail));
    const visitConstructorNames = isUi && !isHarnessOrFixturePath(file) &&
      createConstructorNameVisitor(loadTlConstructorNames(root), (node, detail) => push('ui_tl_constructor_name', node, detail), schema.capabilities);

    walk(ast, (node, ancestors) => {
      const spec = moduleSpecifier(node, file);
      if(spec) {
        options.checkLayer?.(file, spec);
        checkImportSpecifier(spec, node);
      }

      if(visitRequests) visitRequests(node, ancestors);
      if(!isUi) return;
      if(visitFieldNames) visitFieldNames(node, ancestors);
      if(visitRightNames) visitRightNames(node, ancestors);
      if(visitConstructorNames) visitConstructorNames(node, ancestors);

      // 1. UI manager access
      if(node.type === 'Identifier' && node.name === 'managers') {
        const parent = ancestors[ancestors.length - 1];
        // Avoid double-counting shorthand `{managers}` (key and value are both Identifiers)
        if(!(parent?.type === 'ObjectProperty' && parent.shorthand && parent.value === node)) {
          push('ui_manager_access', node, 'managers');
        }
      }

      if(node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression') {
        const prop = getMemberPropName(node);
        if(prop && MANAGER_NAMES.has(prop)) {
          const isApiManagerProp = prop === 'apiManager' && node.object?.type === 'Identifier' && node.object.name === 'props';
          if(!isApiManagerProp) {
            push('ui_manager_access', node, `.${prop}`);
          }
        } else if(prop === 'rootScope') {
          const objProp = getMemberPropName(node.object);
          const objId = node.object?.type === 'Identifier' ? node.object.name : null;
          if(objProp === 'managers' || objId === 'managers' || objProp === 'acknowledged' || objProp === 'all') {
            push('ui_manager_access', node, 'managers.rootScope');
          }
        } else if(prop && TL_FIELD_NAMES.has(prop)) {
          push('ui_tl_field_access', node, `.${prop}`);
        } else if(prop === '_' && !isHarnessOrFixturePath(file)) {
          const parent = ancestors[ancestors.length - 1];
          const isWriteTarget = parent?.type === 'AssignmentExpression' && parent.left === node;
          if(!isWriteTarget) {
            push('ui_tl_discriminator_read', node, node.computed ? `['_']` : '._');
          }
        }
      }

      if(node.type === 'BinaryExpression' && node.operator === 'in' && isStringLiteralNode(node.left) && node.left.value === '_' && !isHarnessOrFixturePath(file)) {
        push('ui_tl_discriminator_read', node, `'_' in`);
      }

      if(node.type === 'ObjectPattern' && !isHarnessOrFixturePath(file)) {
        for(const prop of node.properties || []) {
          const keyName = getObjectPropKeyName(prop);
          if(keyName === '_') {
            push('ui_tl_discriminator_read', prop, `{_: ...}`);
          }
        }
      }

      if(node.type === 'ObjectProperty' || node.type === 'Property') {
        const keyName = getObjectPropKeyName(node);
        if(keyName && MANAGER_NAMES.has(keyName)) {
          push('ui_manager_access', node, `key ${keyName}:`);
        }
        if(keyName === '_' && isStringLiteralNode(node.value)) {
          const parent = ancestors[ancestors.length - 1];
          if(parent?.type === 'ObjectExpression') {
            push('ui_tl_constructor_literal', node, `{_: '${node.value.value}'}`);
          }
        }
      }

      if(node.type === 'VariableDeclarator' && node.id?.type === 'ObjectPattern' && node.init) {
        for(const prop of node.id.properties) {
          if(prop.type === 'ObjectProperty' && prop.key?.type === 'Identifier' && MANAGER_NAMES.has(prop.key.name)) {
            push('ui_manager_access', prop, `destructure ${prop.key.name}`);
          }
        }
      }

      // 2. UI rootScope event use
      if(node.type === 'CallExpression' || node.type === 'OptionalCallExpression') {
        const callee = node.callee;
        if(callee?.type === 'MemberExpression' || callee?.type === 'OptionalMemberExpression') {
          const method = getMemberPropName(callee);
          const obj = callee.object;
          if(
            obj?.type === 'Identifier' &&
            obj.name === 'rootScope' &&
            (method === 'addEventListener' || method === 'removeEventListener' || method === 'dispatchEvent' || method === 'dispatchEventSingle')
          ) {
            push('ui_root_scope_events', node, `rootScope.${method}`);
          }
          if(
            method === 'add' &&
            node.arguments[0]?.type === 'Identifier' &&
            node.arguments[0].name === 'rootScope'
          ) {
            push('ui_root_scope_events', node, 'listenerSetter.add(rootScope)');
          }
        }
      }

      // 3. UI TL constructor checks (_ === '...', switch(x._) cases, {_: '...'})
      if(isTlPredicateExpression(node)) {
        push('ui_tl_constructor_literal', node, code.slice(node.start, node.end).slice(0, 60));
      }
      if(node.type === 'SwitchStatement' && isUnderscoreMember(node.discriminant)) {
        for(const switchCase of node.cases || []) {
          if(isStringLiteralNode(switchCase.test)) {
            push('ui_tl_constructor_literal', switchCase, `case '${switchCase.test.value}'`);
          }
        }
      }
    });
  }

  if(file.endsWith('.vue')) {
    for(const template of extractTemplateBlocks(source, file)) {
      if(isUi) {
        scanVueTemplate(template, file, findings, loadTlFieldNames(root, file), loadTlConstructorNames(root));
      }
      if(checkBackendMembers) {
        scanVueTemplateBackendMembers(template, {
          file,
          schema,
          findings,
          topLevelBindings: topLevelBackendBindings
        });
      }
      if(topLevelKindBindings.size > 0) {
        scanVueTemplateKindEnums(template, {
          file,
          findings,
          topLevelKindBindings
        });
      }
    }
  }

  return findings;
}

const TEST_SOURCE_EXTS = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.vue']);

function listAdditionalFiles(srcDir, root, submodulePaths) {
  const inventory = new Set();
  const styles = [];
  const testFiles = [];
  const visit = (dir) => {
    for(const entry of readdirSync(dir, {withFileTypes: true})) {
      const abs = join(dir, entry.name);
      if(entry.isDirectory()) {
        if(entry.name === 'node_modules' || entry.name === 'vendor' || entry.name.startsWith('.')) {
          continue;
        }
        if(submodulePaths.has(relativePosix(root, abs))) {
          continue;
        }
        visit(abs);
      } else {
        const rel = relativePosix(root, abs);
        inventory.add(rel);
        if(/\.(?:s?css|sass)$/.test(rel) && isLayerSource(rel)) styles.push(rel);
        if(!TEST_SOURCE_EXTS.has(extname(abs).toLowerCase()) || abs.endsWith('.d.ts')) continue;
        if(rel.startsWith('src/tests/') || /(?:^|\/)[^/]+\.(?:test|spec)\.[^.]+$/.test(rel)) {
          testFiles.push(abs);
        }
      }
    }
  };
  visit(srcDir);
  return {testFiles: testFiles.sort(), inventory, styles};
}

export function scanRepository(root = ROOT) {
  const parser = loadParser(root);
  const schema = loadBackendSchema(root, parser);
  const submodulePaths = readSubmodulePaths(root);
  const prodFiles = listProductionFiles(join(root, 'src'), root);
  const {testFiles, inventory, styles} = listAdditionalFiles(join(root, 'src'), root, submodulePaths);
  const {check, edges, reachableFrom} = createLayerCheck(inventory, readFileSync(join(root, 'vite.config.mjs'), 'utf8'));
  for(const file of styles) {
    for(const spec of styleImports(readFileSync(join(root, file), 'utf8'))) check(file, spec);
  }
  const findings = [];
  const counts = Object.fromEntries(RULES.map((rule) => [rule, 0]));

  for(const abs of prodFiles) {
    const rel = relativePosix(root, abs);
    const source = readFileSync(abs, 'utf8');
    const checkLayer = isLayerSource(rel) ? check : undefined;
    if(checkLayer && rel.endsWith('.vue')) {
      for(const spec of styleImports(source)) check(rel, spec);
    }
    const fileFindings = analyzeSource(source, rel, parser, schema, {root, checkLayer});
    for(const finding of fileFindings) {
      findings.push(finding);
      counts[finding.rule] = (counts[finding.rule] || 0) + 1;
    }
  }

  for(const abs of testFiles) {
    const rel = relativePosix(root, abs);
    const source = readFileSync(abs, 'utf8');
    const fileFindings = analyzeSource(source, rel, parser, schema, {root, kindOnly: true});
    for(const finding of fileFindings) {
      findings.push(finding);
      counts[finding.rule] = (counts[finding.rule] || 0) + 1;
    }
  }

  const entries = [
    'src/startup/main.js',
    'src/startup/shellHost.js',
    'src/startup/provider.mjs',
    'src/backends/memory/index.js',
    ...discoverWorkerEntries(root)
  ];
  if(entries.includes('sw.js')) {
    const serviceWorker = readFileSync(join(root, 'sw.js'), 'utf8');
    for(const spec of extractImportSpecifiers(serviceWorker, 'sw.js', parser)) check('sw.js', spec);
  }
  const reached = reachableFrom(entries);
  const unreachable = [...prodFiles.map(file => relativePosix(root, file)), ...styles]
    .filter(file => isLayerSource(file) && !reached.has(file) && sourceLayer(file)).sort();
  return {
    counts, findings, unreachable,
    layerEdges: [...edges].sort(),
    scannedFiles: prodFiles.length + testFiles.length + styles.length
  };
}

export function evaluateBaseline(counts, baseline) {
  return compareCounts(counts, baseline, RULE_GUIDANCE, ZERO_BASELINE_RULES);
}

export function run(argv = process.argv.slice(2)) {
  const updateBaseline = argv.includes('--update-baseline');
  const json = argv.includes('--json');
  const {counts, findings, layerEdges, scannedFiles, unreachable} = scanRepository(ROOT);
  const allowed = JSON.parse(readFileSync(LAYER_BASELINE, 'utf8'));
  const added = layerEdges.filter(edge => !allowed.includes(edge));
  const removed = allowed.filter(edge => !layerEdges.includes(edge));
  if(added.length) {
    process.stderr.write('New layer imports. Move the operation to its owner or inject a neutral port:\n' + added.join('\n') + '\n');
  }

  if(!existsSync(BASELINE_PATH)) {
    process.stderr.write(`backend-boundary: missing baseline file ${relativePosix(ROOT, BASELINE_PATH)}\n`);
    return 1;
  }

  const baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8'));
  const evaluation = evaluateBaseline(counts, baseline);

  if(updateBaseline) {
    if(added.length) return 1;
    if(evaluation.regressions.length) {
      process.stderr.write('Resolve boundary regressions before lowering the baseline: ' +
        evaluation.regressions.map(item => item.rule).join(', ') + '\n');
      return 1;
    }
    writeBaseline(LAYER_BASELINE, layerEdges);
    const nextBaseline = {};
    for(const rule of RULES) {
      if(ZERO_BASELINE_RULES.has(rule)) continue;
      nextBaseline[rule] = counts[rule] ?? 0;
    }
    writeBaseline(BASELINE_PATH, nextBaseline);
    process.stdout.write(`Updated ${relativePosix(ROOT, BASELINE_PATH)}:\n${JSON.stringify(nextBaseline, null, 2)}\n`);
    return 0;
  }

  if(removed.length) {
    process.stderr.write('Remove obsolete layer exceptions with --update-baseline:\n' + removed.join('\n') + '\n');
  }
  if(added.length || removed.length || (argv.includes('--fail-unreachable') && unreachable.length)) evaluation.ok = false;
  if(json) {
    process.stdout.write(`${JSON.stringify({scannedFiles, counts, baseline, layerEdges, added, removed, unreachable, ...evaluation}, null, 2)}\n`);
  } else {
    process.stdout.write(`backend-boundary (${scannedFiles} files scanned):\n`);
    process.stdout.write(`  layer imports: ${layerEdges.length} / ${allowed.length}\n`);
    if(unreachable.length) {
      process.stdout.write(`  Unreachable source files (${unreachable.length}). Connect their entry points or remove replaced code.\n`);
      for(const file of unreachable) process.stdout.write(`    ${file}\n`);
    }
    for(const rule of RULES) {
      const current = counts[rule];
      const expected = baseline[rule] ?? 0;
      const status = current > expected ? 'FAIL (+' + (current - expected) + ')' :
        current < expected ? 'STALE (-' + (expected - current) + ')' : 'OK';
      process.stdout.write(`  ${rule}: ${current} / ${expected} [${status}]\n`);
    }
  }

  if(!evaluation.ok) {
    for(const item of evaluation.regressions) {
      const samples = findings
        .filter((f) => f.rule === item.rule)
        .slice(0, 5)
        .map((f) => `${f.file}:${f.line} (${f.detail})`)
        .join(', ');
      process.stderr.write(
        `\n[REGRESSION] ${item.rule}: ${item.current} exceeds baseline ${item.baseline} (+${item.delta}).\n` +
        `  How to fix: ${item.guidance}\n` +
        (samples ? `  Samples: ${samples}\n` : '')
      );
    }
    for(const item of evaluation.staleHigh) {
      process.stderr.write(
        `\n[STALE BASELINE] ${item.rule}: current count is ${item.current} but baseline is ${item.baseline} (-${item.delta}).\n` +
        `  Lower scripts/backend-boundary-baseline.json (run: node scripts/check-backend-boundary.mjs --update-baseline) so regressions stay blocked.\n`
      );
    }
    return 1;
  }

  return 0;
}

if(process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = run();
}
