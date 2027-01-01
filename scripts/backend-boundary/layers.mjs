import {providerRoot} from '../../src/startup/provider.mjs';
import {basename, dirname, join} from 'node:path';

const UI_MODULES = new Set(`
helpers/addAnchorListener helpers/animateSomethingWithScroll helpers/audioAssetPlayer
helpers/blur helpers/canvas/shimmer helpers/colorAccent helpers/contextMenuController helpers/copyContact
helpers/copyMediaToClipboard helpers/createNotificationImage helpers/createPoster helpers/date
helpers/date/formatFormattedDate helpers/detectLanguageForTranslation helpers/dialogs/isDialogUnread
helpers/dialogsPlaceholder helpers/documentThumbnails/classify helpers/documentThumbnails/index
helpers/dropdownHover helpers/electronWindowShell helpers/fastSmoothScroll helpers/files/getFileMimeType
helpers/files/readAudioTags helpers/formatBytes helpers/formatPhoneNumber helpers/getBotPrivacyPolicy
helpers/getFileAndOpenEditor helpers/getImageFromStrippedThumb helpers/getPollCountryName
helpers/getStrippedThumbIfNeeded helpers/getWebFileLocation helpers/gifToVideo
helpers/heavyQueue helpers/idleSuspension helpers/installColumnResize helpers/isBackendOffline
helpers/isDeletedOrUnavailableError helpers/liteMode helpers/mediaPreviewLabel helpers/movToVideo
helpers/movablePanel helpers/musicListenTracker helpers/overlayClickHandler
helpers/overlayNavigation helpers/paymentsWrapCurrencyAmount helpers/peerDialogType helpers/peerDisplayName
helpers/pickPatternEmojiColor helpers/positionMenu helpers/preloadAnimatedEmojiSticker helpers/preloadVideo
helpers/prepareTextWithEntitiesForCopying helpers/saveLottiePreview helpers/scrollSaver helpers/searchListLoader
helpers/sequentialDom helpers/setAttachmentSize helpers/setBadgeContent
helpers/shouldDisplayGiftCodeAsGift helpers/starsTransactionTitleKey helpers/themeController
helpers/updateColumnWidths helpers/video/detectVideoHasSound helpers/wallPaperColors lib/appSettingsContract
lib/calls/applyDeviceToActiveCall lib/calls/callInstance lib/calls/callInstance/p2pConnection
lib/calls/callInstanceBase lib/calls/callsController lib/calls/groupCallConnectionInstance
lib/calls/groupCallInstance lib/calls/groupCallInstance/mediaAndParticipants lib/calls/groupCallsController
lib/calls/rtmpCallsController lib/peerTranslationSources lib/richMessage lib/richTextProcessor/combineSameEntities
lib/richTextProcessor/concatTextsWithEntities lib/richTextProcessor/findConflictingEntity
lib/richTextProcessor/getAbbreviation lib/richTextProcessor/getEmojiEntityFromEmoji
lib/richTextProcessor/getMessageEntityFromDocIdOrEmoji lib/richTextProcessor/inlineMarkdownToRichText
lib/richTextProcessor/mergeEntities lib/richTextProcessor/parseEntities lib/richTextProcessor/parseMarkdown
lib/richTextProcessor/parseMarkdownToPage lib/richTextProcessor/sliceTextWithEntities
lib/richTextProcessor/truncateTextWithEntities lib/richTextProcessor/wrapAbbreviation
lib/richTextProcessor/wrapDraftText lib/richTextProcessor/wrapEmojiText lib/richTextProcessor/wrapMessageEntities
lib/richTextProcessor/wrapPlainText lib/richTextProcessor/wrapRichText lib/richTextProcessor/wrapSingleEmoji
lib/richTextProcessor/wrapTelegramRichText lib/richTextProcessor/wrapTelegramUrlToAnchor
lib/richTextProcessor/wrapTextWithEntities lib/richTextProcessor/wrapTopicThreadAnchor
lib/richTextProcessor/wrapUrl lib/singleInstance ugram/storage/chatHistoryDownloader
ugram/storage/localHistorySyncer
`.trim().split(/\s+/));

const telegram = 'backends/telegram';

function legacyLayer(file) {
  const [, top, name, part] = file.split('/');
  if(UI_MODULES.has(file.slice(4, -3))) return 'ui';
  if(/^layer\./.test(top)) return telegram;
  if(top === 'scripts') return /^(schema[_.]|format_schema\.|countries\.mtproto)/.test(basename(file)) ? telegram : undefined;
  if(/^(components|pages|vue|stores|hooks|scss|materialize\.scss|codeLanguages|codeLanguages\.js|icons(?:Reverse)?\.js|emoji_test\.js)$/.test(top)) return 'ui';
  if(top === 'environment' && name === 'overlayScrollSupport.js') return 'ui';
  if(top === 'config' && name === 'state.js') return telegram;
  if(/^(environment|config|countries\.js|lang(?:Sign)?\.js|langPackLocalVersion\.js)$/.test(top)) return 'host';
  if(top === 'helpers') {
    if(name === 'dom' && /^(loadedUrlCache|dispatchEvent|loadScript)\.js$/.test(part)) return 'host';
    return /^(dom|emptyListLoader\.js|mediaSizes\.js|wrapAsyncClickHandler\.js|onMediaLoad\.js|averageColor\.js)$/.test(name) ? 'ui' : 'host';
  }
  if(top === 'ugram') {
    if(name === 'appManagers' || (name === 'storage' && part === 'localCache.worker.js')) return telegram;
    return /^(platform|spellcheck|storage)$/.test(name) ? 'host' : 'ui';
  }
  if(top === 'lib') {
    if(/^(appManagers|mtproto|storages|apiManagerProxy(?:Utils|\.js)?|getProxiedManagers\.js|webPushApiManager\.js|telegramMeWebManager\.js|rootScope\.js)$/.test(name)) return telegram;
    if(name === 'rtmp' && part === 'url.js') return telegram;
    if(name === 'mainWorker' && /^(index\.worker|useAutoLock)\./.test(part)) return telegram;
    if(name === 'calls' && part === 'e2e') return telegram;
    if(name === 'files' && /^download(Storage|Writer)\./.test(part)) return telegram;
    if(name === 'hls' && /^(onHls|fetchAndConcat)/.test(part)) return telegram;
    if(name === 'serviceWorker' && /^(push|watchMtprotoOnDev|index\.service|share|rtmp|stream|download)\./.test(part)) return telegram;
    if(name === 'lottie' && /^(lottieLoader|lottiePlayer|player)\b/.test(part)) return 'ui';
    if(/^(customEmoji|appImManager.*|appDialogsManager.*|appDownloadManager\.js|internalLink.*|uiNotifications.*|mediaPlayer|chatBackgroundStore\.js|langPack\.js|desktopShortcuts.*|cropper\.js|export|subscribeToRootScopeEvent\.js)$/.test(name)) return 'ui';
    return 'host';
  }
  throw new Error('Classify this source by ownership before adding imports: ' + file);
}

export function isLayerSource(file) {
  return /^src\/(?!tests\/|scripts\/|vendor\/|mock\/|test_)/.test(file) && !/\.(?:test|spec)\./.test(file);
}

export function sourceLayer(file) {
  const [, top, provider] = file.split('/');
  if(top === 'backends') return 'backends/' + provider;
  if(['backend', 'host', 'ui'].includes(top)) return top;
  if(file === 'sw.js' || top === 'startup' || top === 'index.js') return 'composition';
  if(/^(tests|vendor|mock|langPackLocalVersion\.example\.js|test_.*)$/.test(top)) return;
  return legacyLayer(file);
}

export function allowsImport(from, to) {
  if(!from || !to || from === 'composition' || from === to) return true;
  const provider = from.startsWith('backends/');
  if(provider && to === 'backends/shared') return true;
  return (provider || from === 'ui') && (to === 'host' || to === 'backend');
}

export function moduleSpecifier(node, file) {
  if(['ImportDeclaration', 'ExportAllDeclaration', 'ExportNamedDeclaration'].includes(node.type)) {
    return node.source?.value;
  }
  const dynamic = node.type === 'ImportExpression' || node.callee?.type === 'Import';
  const url = node.type === 'NewExpression' && node.callee.name === 'URL' && node.arguments[1]?.object?.type === 'MetaProperty';
  const requireCall = node.type === 'CallExpression' && node.callee?.name === 'require';
  if(!dynamic && !url && !requireCall) return;
  const arg = node.source || node.arguments[0];
  if(arg?.type === 'StringLiteral') return arg.value;
  if(arg?.type === 'TemplateLiteral' && !arg.expressions.length) return arg.quasis[0].value.cooked;
  if(dynamic || url) throw new Error('Use a static module path for layer checks in ' + file);
}

export function styleImports(text) {
  const styles = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  return [...styles.matchAll(/(?:@(?:use|forward|import)|@include\s+meta\.load-css\()\s*['"]([^'"]+)['"]/g)]
    .map(([, path]) => /^[.@/]|^sass:/.test(path) ? path : './' + path);
}

export function viteAliases(config) {
  return Object.fromEntries([...config.matchAll(/'(@\w*)':\s*resolve\(rootDir, '([^']+)'\)/g)].map(match => match.slice(1)));
}

export function localPath(file, path, aliases) {
  const [key, ...rest] = path.split('/');
  if(Object.hasOwn(aliases, key)) return join(aliases[key], ...rest);
  if(path.startsWith('.')) return join(dirname(file), path);
  if(/^\/?src\//.test(path)) return path.replace(/^\//, '');
}

const extensions = ['', '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.vue', '.json', '.scss', '.css', '.sass'];
const candidates = [...extensions, ...extensions.slice(1).map(ext => '/index' + ext)];

export function lookupModule(path, inventory) {
  if(!path) return;
  for(const suffix of candidates) if(inventory.has(path + suffix)) return path + suffix;
  const partial = join(dirname(path), '_' + basename(path));
  for(const suffix of ['', '.scss', '.sass']) if(inventory.has(partial + suffix)) return partial + suffix;
}

export function createLayerCheck(inventory, config) {
  const aliases = {...viteAliases(config), '@provider': providerRoot};
  if(aliases['@'] !== 'src' || !aliases['@backend']) throw new Error('Review layer resolution against Vite aliases');
  const edges = new Set();
  const imports = new Map();
  function check(file, specifier) {
    const path = localPath(file, specifier.split(/[?#]/)[0], aliases);
    const target = lookupModule(path, inventory);
    if(!target) return;
    if(!imports.has(file)) imports.set(file, new Set());
    imports.get(file).add(target);
    const from = sourceLayer(file);
    const to = sourceLayer(target);
    if(!allowsImport(from, to)) edges.add(file + ' -> ' + target);
  }
  function reachableFrom(entries) {
    const reached = new Set(entries);
    for(const file of reached) {
      for(const target of imports.get(file) ?? []) reached.add(target);
    }
    return reached;
  }
  return {check, edges, reachableFrom};
}
