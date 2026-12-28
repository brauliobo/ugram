import {readdirSync, readFileSync} from 'node:fs';
import {join as joinPath, relative, resolve} from 'node:path';
import {compileTemplate, parse} from '@vue/compiler-sfc';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import {
  createRuntimeMountGuard,
  installMockRootScopeManagers,
  stubJsdomBrowserGlobals
} from './helpers/runtimeMountGuard';

vi.hoisted(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: false,
    media: '',
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {}
  })));
  vi.stubGlobal('Worker', class Worker {
    addEventListener() {}
    removeEventListener() {}
    postMessage() {}
    terminate() {}
  });
  vi.stubGlobal('SharedWorker', class SharedWorker {
    constructor() {
      this.port = {
        addEventListener() {},
        removeEventListener() {},
        postMessage() {},
        start() {}
      };
    }
    addEventListener() {}
  });
  vi.stubGlobal('ResizeObserver', class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  vi.stubGlobal('IntersectionObserver', class IntersectionObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  });
});

const wrapStickerSpy = vi.fn(({doc, div}) => {
  // Explicitly verify reactive Proxy DataCloneError cannot occur (mirrors worker postMessage)
  structuredClone(doc);
  if(div) {
    const img = document.createElement('span');
    img.className = 'mock-sticker';
    img.dataset.docId = String(doc?.id ?? '');
    div.replaceChildren(img);
  }
  return Promise.resolve();
});

const popupCreateSpy = vi.fn(() => ({show: vi.fn()}));
const toastNewSpy = vi.fn();
const hideToastSpy = vi.fn();

vi.mock('@lib/langPack', () => {
  const I18n = {
    format: (key, _plain, args) => args?.length ? `${key}:${args.join(',')}` : key,
    getIsRTL: () => false,
    getSnapshot: () => ({isRTL: false}),
    subscribe: () => () => {},
    weakMap: new WeakMap(),
    IntlElement: class IntlElement {
      constructor({key} = {}) {
        this.element = document.createElement('span');
        this.element.textContent = key || '';
      }
      compareAndUpdate() {}
    },
    IntlDateElement: class IntlDateElement {
      constructor({date} = {}) {
        this.element = document.createElement('span');
        this.element.textContent = date ? new Date(date).toISOString() : '';
      }
      update() {}
    }
  };
  const i18n = (key, args) => {
    const span = document.createElement('span');
    span.className = 'i18n';
    span.textContent = args?.length ? `${key}(${args.length})` : key;
    return span;
  };
  return {default: I18n, I18n, i18n, join: (arr) => arr};
});

vi.mock('@components/chat/input', () => ({
  default: {
    sendMessageWithForward: vi.fn(async() => ({}))
  }
}));

vi.mock('@components/popups/scheduleSendingPopup', () => ({
  default: vi.fn()
}));

vi.mock('@components/vueTabs/SessionAvatar.vue', () => ({
  default: {
    __vapor: true,
    name: 'SessionAvatarStub',
    props: ['peerId', 'size', 'middleware'],
    setup() {
      const el = document.createElement('span');
      el.className = 'session-avatar-stub';
      return el;
    }
  }
}));

vi.mock('@components/wrappers/sticker', () => ({
  default: (...args) => wrapStickerSpy(...args)
}));

vi.mock('@components/wrappers/localSticker', () => ({
  default: vi.fn(async({container, assetName}) => {
    if(container) {
      const el = document.createElement('span');
      el.className = 'mock-local-sticker';
      el.dataset.asset = assetName || '';
      container.replaceChildren(el);
    }
  })
}));

vi.mock('@components/wrappers/peerTitle', () => ({
  default: vi.fn(async({peerId, plainText}) => {
    const text = `Peer ${peerId}`;
    if(plainText) return text;
    const span = document.createElement('span');
    span.textContent = text;
    return span;
  })
}));

vi.mock('@components/vueTabs/legacyAnimation', () => ({
  mountLegacyAnimation: vi.fn(async({container}) => {
    if(container) {
      const el = document.createElement('div');
      el.className = 'mock-legacy-animation';
      container.replaceChildren(el);
    }
    return () => {};
  })
}));

vi.mock('@components/inputFieldAnimated', () => ({
  default: class MockInputFieldAnimated {
    constructor() {
      this.input = document.createElement('div');
      this.input.className = 'input-field-input';
      this.inputFake = document.createElement('div');
      this.inputFake.className = 'input-field-input';
      this.placeholder = document.createElement('span');
    }
  }
}));

vi.mock('@components/chat/sendContextMenu', () => ({
  default: class MockSendMenu {
    setPeerParams() {}
  }
}));

vi.mock('@components/toast', () => ({
  toastNew: (...args) => toastNewSpy(...args),
  hideToast: (...args) => hideToastSpy(...args)
}));

vi.mock('@components/popups/stars', () => ({
  default: class MockPopupStars {}
}));

vi.mock('@stores/stars', () => ({
  default: (isTon) => {
    const accessor = () => isTon ? 2_500_000_000 : 1250;
    accessor.subscribe = () => () => {};
    return accessor;
  }
}));

vi.mock('@stores/appState', async(importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useAppConfig: () => ({freeze_appeal_url: 'https://t.me/spambot'}),
    useIsFrozen: () => false
  };
});

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getPeer: (peerId) => ({
      _: peerId > 0 ? 'user' : 'channel',
      id: Math.abs(peerId),
      first_name: peerId > 0 ? `User ${peerId}` : undefined,
      title: peerId < 0 ? `Chat ${Math.abs(peerId)}` : undefined,
      pFlags: {}
    }),
    isBotforum: () => false,
    isForum: () => false
  }
}));

vi.mock('@lib/appImManager', () => ({
  default: {
    joinLiveStream: vi.fn(),
    initGifting: vi.fn(),
    setInnerPeer: vi.fn(async() => {})
  }
}));

import {mountVueRegion, VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import '@helpers/peerIdPolyfill';
import PopupElement from '@components/popups';
import showForwardPopup from '@components/popups/forward';
import EmoticonsSearch from '@components/emoticonsDropdown/EmoticonsSearch.vue';
import EmoticonsSearchController from '@components/emoticonsDropdown/emoticonsSearchController';
import ChatFoldersTab from '@components/vueTabs/ChatFoldersTab.vue';
import SettingsOverviewProfileHeader from '@components/vueTabs/SettingsOverviewProfileHeader.vue';
import AboutAdPopup from '@components/popups/AboutAdPopup.vue';
import FrozenPopup from '@components/popups/FrozenPopup.vue';
import NoForwardsPopup from '@components/popups/NoForwardsPopup.vue';
import ToggleReadDatePopup from '@components/popups/ToggleReadDatePopup.vue';
import MakePaidPopup from '@components/popups/MakePaidPopup.vue';
import ReassignBoostPopup from '@components/popups/ReassignBoostPopup.vue';
import FloatingStarsBalance from '@components/popups/FloatingStarsBalance.vue';
import {createTopbarPlate} from '@components/chat/topbarPlate';
import createChatLivePlate from '@components/chat/topbarLive/container';

const ROOT_DIR = process.cwd();

function walkFiles(dir, predicate, out = []) {
  for(const entry of readdirSync(dir, {withFileTypes: true})) {
    const fullPath = joinPath(dir, entry.name);
    if(entry.isDirectory()) {
      walkFiles(fullPath, predicate, out);
    } else if(predicate(fullPath, entry.name)) {
      out.push(fullPath);
    }
  }
  return out;
}

function stripStringsAndComments(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/'(?:\\.|[^'\\])*'/g, '\'\'')
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/`(?:\\.|[^`\\])*`/g, '``');
}

function extractBalancedCallArgs(source, openParenIndex) {
  let depth = 1;
  let i = openParenIndex + 1;
  while(i < source.length && depth > 0) {
    const ch = source[i];
    if(ch === '(') depth++;
    else if(ch === ')') depth--;
    i++;
  }
  return source.slice(openParenIndex + 1, i - 1);
}

function extractEnclosingBlockPrefix(source, index) {
  let depth = 0;
  for(let i = index - 1; i >= 0; i--) {
    const ch = source[i];
    if(ch === '}') {
      depth++;
    } else if(ch === '{') {
      if(depth === 0) {
        return source.slice(i + 1, index);
      }
      depth--;
    }
  }
  return source.slice(0, index);
}

// Frozen baseline of legacy files with hardcoded #hex in <style> blocks.
// Any NEW hardcoded #hex in any .vue file fails the static sweep.
const LEGACY_STYLE_HEX_ALLOWLIST = new Set([
  'src/components/forumTab/CommunityForumSurface.vue',
  'src/components/mediaViewer/ProfileDetailViewer.vue',
  'src/components/popups/PickUserPopup.vue',
  'src/components/popups/aiEditorPopup/AiEditorPopup.vue',
  'src/components/profile/PeerProfile.vue',
  'src/components/stories/StoriesProfileGrid.vue',
  'src/components/stories/StoriesRail.vue',
  'src/components/stories/StoryViewer.vue',
  'src/components/vueTabs/AdminRecentActionsPeer.vue',
  'src/components/vueTabs/CommunityAvatar.vue',
  'src/components/vueTabs/EditBotAvatar.vue',
  'src/components/vueTabs/EditProfileAvatar.vue',
  'src/components/vueTabs/MyStoriesTab.vue',
  'src/components/vueTabs/PeerSelector.vue',
  'src/components/vueTabs/PeerSelectorRow.vue',
  'src/components/vueTabs/SessionAvatar.vue',
  'src/components/vueTabs/SharedFolderPeerRow.vue',
  'src/vue/call/GroupCallPopup.vue'
]);

const LEGACY_TRANSITION_ALLOWLIST = new Set([
  'src/components/passcodeLock/SimplePopup.vue',
  'src/components/vueTabs/DirectMessagesTab.vue',
  'src/components/vueTabs/PrivacyMessagesTab.vue',
  'src/vue/auth/AuthCodeInput.vue'
]);

describe('Vapor static TDZ & SFC safety sweep', () => {
  it('detects zero synchronous TDZ hazards in popup and sidebarLeft wrappers', () => {
    const dirs = [
      resolve(ROOT_DIR, 'src/components/popups'),
      resolve(ROOT_DIR, 'src/components/sidebarLeft')
    ];
    const files = dirs.flatMap((dir) =>
      readdirSync(dir)
        .filter((name) => name.endsWith('.js') && !name.endsWith('.test.js') && !name.endsWith('.spec.js'))
        .map((name) => joinPath(dir, name))
    );

    const declRegex = /\bconst\s+(popup|handle)\s*=\s*(?:show\w+|createVuePopup)\s*\(/g;
    const syncMountCallbackRegex = /\b(?:onChange|onSelectionChange|onMount|onMounted|onReady|onRender|render|setup)\s*:/;
    const hazards = [];

    for(const file of files) {
      const raw = readFileSync(file, 'utf8');
      const cleaned = stripStringsAndComments(raw);
      declRegex.lastIndex = 0;

      let match;
      while((match = declRegex.exec(cleaned))) {
        const varName = match[1];
        const openParenIndex = match.index + match[0].length - 1;
        const callArgs = extractBalancedCallArgs(cleaned, openParenIndex);
        const varAccessRegex = new RegExp(`\\b${varName}\\s*(?:\\.|\\?\\.)`);

        // 1. Check if the same variable is accessed synchronously in a mount-time callback inside its own initializer
        if(varAccessRegex.test(callArgs)) {
          const lines = callArgs.split('\n');
          for(let i = 0; i < lines.length; i++) {
            if(syncMountCallbackRegex.test(lines[i])) {
              const snippet = lines.slice(i, i + 6).join('\n');
              if(varAccessRegex.test(snippet)) {
                hazards.push(`${relative(ROOT_DIR, file)}: synchronous TDZ risk on "${varName}" inside mount callback`);
              }
            }
          }
        }

        // 2. Check if an earlier expression in the same enclosing block references `const popup/handle` before declaration
        const sameScopePrefix = extractEnclosingBlockPrefix(cleaned, match.index);
        const priorDeclRegex = new RegExp(`\\b(?:let|var|const)\\s+${varName}\\b`);
        if(!priorDeclRegex.test(sameScopePrefix) && varAccessRegex.test(sameScopePrefix)) {
          hazards.push(`${relative(ROOT_DIR, file)}: "${varName}" referenced before "const ${varName} = ..." declaration`);
        }
      }
    }

    expect(hazards).toEqual([]);
  });

  it('verifies all Vue SFCs compile cleanly in Vapor mode with zero VDOM directive or new style-hex regressions', () => {
    const vueFiles = [
      ...walkFiles(resolve(ROOT_DIR, 'src/components'), (_p, name) => name.endsWith('.vue')),
      ...walkFiles(resolve(ROOT_DIR, 'src/vue'), (_p, name) => name.endsWith('.vue'))
    ];

    expect(vueFiles.length).toBeGreaterThan(100);

    const compileErrors = [];
    const vdomDirectiveViolations = [];
    const invalidVElseViolations = [];
    const newHexViolations = [];
    const newTransitionViolations = [];

    for(const file of vueFiles) {
      const rel = relative(ROOT_DIR, file);
      const source = readFileSync(file, 'utf8');
      const {descriptor, errors} = parse(source, {filename: file});

      if(errors.length) {
        compileErrors.push(`${rel}: parse error: ${errors.map((e) => e.message).join('; ')}`);
        continue;
      }

      if(descriptor.scriptSetup) {
        // VDOM custom directive signature `(el, {value})` breaks in Vapor `(node, valueGetter)`
        if(/\bconst\s+v[A-Z]\w*\s*=\s*(?:\([^)]*\{[^}]*\bvalue\b[^}]*\}|\([^,]+,\s*binding\b)/.test(descriptor.scriptSetup.content)) {
          vdomDirectiveViolations.push(rel);
        }
      }

      if(descriptor.template) {
        const isPug = descriptor.template.lang === 'pug';
        const templateContent = descriptor.template.content;

        // Invalid non-empty v-else value in Pug ("" and "true" are valid Pug boolean syntax)
        if(isPug && /\bv-else\s*=\s*['"](?!true['"]|['"])[^'"]+['"]/.test(templateContent)) {
          invalidVElseViolations.push(rel);
        }

        if(!LEGACY_TRANSITION_ALLOWLIST.has(rel) && /<(?:Transition|transition|TransitionGroup|transition-group)\b|\b(?:Transition|TransitionGroup)\(/.test(templateContent)) {
          newTransitionViolations.push(rel);
        }

        const compiled = compileTemplate({
          filename: file,
          id: rel,
          preprocessLang: descriptor.template.lang,
          preprocessOptions: isPug ? {doctype: 'html'} : undefined,
          source: templateContent,
          vapor: true
        });
        if(compiled.errors.length) {
          compileErrors.push(`${rel}: ${compiled.errors.map((e) => String(e)).join('; ')}`);
        }
      }

      if(!LEGACY_STYLE_HEX_ALLOWLIST.has(rel)) {
        for(const styleBlock of descriptor.styles) {
          if(/#[0-9a-fA-F]{3,8}\b/.test(styleBlock.content)) {
            newHexViolations.push(rel);
            break;
          }
        }
      }
    }

    expect(compileErrors).toEqual([]);
    expect(vdomDirectiveViolations).toEqual([]);
    expect(invalidVElseViolations).toEqual([]);
    expect(newHexViolations).toEqual([]);
    expect(newTransitionViolations).toEqual([]);
  }, 30000);
});

describe('Vapor runtime mount & warning-free smoke suite', () => {
  const guard = createRuntimeMountGuard();
  let restoreManagers;
  let origCreatePopup;

  beforeEach(() => {
    stubJsdomBrowserGlobals();
    document.body.replaceChildren();
    wrapStickerSpy.mockClear();
    popupCreateSpy.mockClear();
    toastNewSpy.mockClear();
    hideToastSpy.mockClear();
    origCreatePopup = PopupElement.createPopup;
    PopupElement.createPopup = popupCreateSpy;
    restoreManagers = installMockRootScopeManagers(rootScope, {}, {myId: 1001, premium: true});
    guard.start();
  });

  afterEach(() => {
    guard.stop();
    PopupElement.createPopup = origCreatePopup;
    restoreManagers?.();
    restoreManagers = undefined;
    document.body.replaceChildren();
  });

  it('mounts showForwardPopup (PickUserPopup + PickUserForwardFooter), filters search, selects recipient, and closes cleanly', async() => {
    await showForwardPopup({'-9001': [10]});
    await new Promise((resolveFn) => setTimeout(resolveFn, 25));
    await nextTick();

    const popup = document.querySelector('[data-testid="forward-share-popup"]');
    expect(popup).not.toBeNull();

    const initialRecipients = popup.querySelectorAll('[data-testid="forward-share-recipient-list"] .popup-forward-recipient');
    expect(initialRecipients.length).toBeGreaterThanOrEqual(2);

    // Search filters recipients
    const searchInput = popup.querySelector('[data-testid="forward-share-search"]');
    expect(searchInput).not.toBeNull();
    searchInput.value = 'Chat 5005';
    searchInput.dispatchEvent(new Event('input', {bubbles: true}));
    await new Promise((resolveFn) => setTimeout(resolveFn, 220));
    await nextTick();

    const filteredRecipients = popup.querySelectorAll('[data-testid="forward-share-recipient-list"] .popup-forward-recipient');
    expect(filteredRecipients.length).toBeGreaterThan(0);
    expect(filteredRecipients.length).toBeLessThan(initialRecipients.length);

    const targetPeerId = filteredRecipients[0].dataset.peerId;
    filteredRecipients[0].click();
    await new Promise((resolveFn) => setTimeout(resolveFn, 15));
    await nextTick();
    const selectedRecipient = popup.querySelector(`[data-testid="forward-recipient-${targetPeerId}"]`);
    expect(selectedRecipient).not.toBeNull();
    expect(selectedRecipient.getAttribute('aria-selected')).toBe('true');

    const sendBtn = popup.querySelector('.simple-message-input-confirm');
    expect(sendBtn).not.toBeNull();
    expect(sendBtn.disabled).toBe(false);

    popup.querySelector('.popup-close')?.click();
    await nextTick();
    guard.assertClean('showForwardPopup');
  });

  it('mounts EmoticonsSearch + EmoticonsSearchController in PURE_VAPOR with categoriesContainer and Uint8Array file_reference without DataCloneError', async() => {
    const fileRef = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    const mockGroup = {
      _: 'emojiGroup',
      id: 'group-smileys',
      title: 'Smileys',
      emoticons: ['😀']
    };
    const mockDocument = {
      _: 'document',
      id: '5190000001',
      access_hash: '987654321',
      file_reference: fileRef,
      mime_type: 'application/x-tgsticker',
      attributes: []
    };

    rootScope.managers.appEmojiManager.getEmojiGroups.mockResolvedValueOnce([
      {group: mockGroup, document: mockDocument}
    ]);

    const categoriesContainer = document.createElement('div');
    categoriesContainer.className = 'emoticons-categories-stub';
    const childRow = document.createElement('div');
    childRow.className = 'emoji-category-row';
    childRow.textContent = 'Smileys';
    categoriesContainer.append(childRow);

    const resultsTarget = document.createElement('div');
    const mountHost = document.createElement('div');
    document.body.append(mountHost, resultsTarget);

    const controller = new EmoticonsSearchController({
      categoriesContainer,
      groupFetcher: vi.fn(async() => ['😀']),
      searchFetcher: vi.fn(async() => []),
      processSearchResult: vi.fn(async() => ({element: categoriesContainer}))
    });

    const handle = mountVueRegion({
      component: EmoticonsSearch,
      target: mountHost,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        controller,
        hasGroups: true,
        resultsTarget,
        type: 'emoji'
      }
    });

    await new Promise((resolveFn) => setTimeout(resolveFn, 15));
    await nextTick();

    // Verify categoriesContainer is attached inside resultsTarget with non-empty children
    expect(resultsTarget.contains(categoriesContainer)).toBe(true);
    expect(categoriesContainer.children.length).toBeGreaterThan(0);

    // Verify group rendered and wrapSticker received structuredClone-safe raw document with Uint8Array
    expect(wrapStickerSpy).toHaveBeenCalledTimes(1);
    const groupBtn = mountHost.querySelector('.emoticons-search-input-category');
    expect(groupBtn).not.toBeNull();
    groupBtn.click();
    await nextTick();
    expect(controller.getSnapshot().group).toEqual(mockGroup);

    handle.unmount();
    controller.destroy();
    guard.assertClean('EmoticonsSearch');
  });

  it('mounts ChatFoldersTab with All Chats (empty title) and custom folders with distinct title and summary elements', async() => {
    const allChatsFilter = {
      _: 'dialogFilterDefault',
      id: 0,
      title: {_: 'textWithEntities', text: '', entities: []},
      pFlags: {}
    };
    const workFilter = {
      _: 'dialogFilter',
      id: 2,
      title: {_: 'textWithEntities', text: 'Work', entities: []},
      pFlags: {groups: true}
    };
    const newsFilter = {
      _: 'dialogFilter',
      id: 3,
      title: {_: 'textWithEntities', text: 'News', entities: []},
      pFlags: {broadcasts: true}
    };

    rootScope.managers.filtersStorage.getDialogFilters.mockResolvedValue([
      allChatsFilter,
      workFilter,
      newsFilter
    ]);

    const tabContainer = document.createElement('div');
    const scrollableContainer = document.createElement('div');
    const mountHost = document.createElement('div');
    document.body.append(tabContainer, scrollableContainer, mountHost);

    const openEditFolder = vi.fn(async() => {});
    const setTabsInSidebar = vi.fn(async() => {});

    const handle = mountVueRegion({
      component: ChatFoldersTab,
      target: mountHost,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        tab: {
          container: tabContainer,
          scrollable: {container: scrollableContainer},
          managers: rootScope.managers,
          middleware: () => true
        },
        payload: {
          filters: Promise.resolve([allChatsFilter, workFilter, newsFilter]),
          animationData: {}
        },
        navigation: {
          openEditFolder
        },
        settings: {
          tabsInSidebar: false,
          setTabsInSidebar
        }
      }
    });

    await new Promise((resolveFn) => setTimeout(resolveFn, 20));
    await nextTick();

    const allChatsRow = mountHost.querySelector('[data-testid="chat-folder-0"]');
    expect(allChatsRow).not.toBeNull();
    const allChatsTitle = allChatsRow.querySelector('.folder-category-title');
    const allChatsSummary = allChatsRow.querySelector('.folder-category-summary');
    expect(allChatsTitle?.textContent?.trim()).toBe('FilterAllChats');
    expect(allChatsSummary?.textContent?.trim()).toBe('FilterAllChatsSubtitle');

    const workRow = mountHost.querySelector('[data-testid="chat-folder-2"]');
    expect(workRow).not.toBeNull();
    const workTitle = workRow.querySelector('.folder-category-title');
    const workSummary = workRow.querySelector('.folder-category-summary');
    expect(workTitle).not.toBeNull();
    expect(workSummary).not.toBeNull();
    expect(workTitle).not.toBe(workSummary);
    expect(workTitle.textContent.trim()).toBe('Work');
    expect(workSummary.textContent.trim()).toBe('FilterAllGroups');

    workRow.querySelector('.folder-category-button').click();
    await nextTick();
    expect(openEditFolder).toHaveBeenCalledWith(workFilter);

    handle.unmount();
    guard.assertClean('ChatFoldersTab');
  });

  it('mounts SettingsOverviewProfileHeader + SettingsOverviewProfileActions and toggles action menu cleanly', async() => {
    const runAction = vi.fn();
    const dispose = vi.fn();
    const snapshot = {
      peerId: 1001,
      name: 'Alice Tester',
      loading: false,
      error: null,
      avatar: {initials: 'AT'},
      status: {kind: 'online'},
      account: {
        phone: '+1 555 123 4567',
        username: 'alice',
        about: 'Building Ugram'
      }
    };
    const controller = {
      getSnapshot: () => snapshot,
      subscribe: (listener) => {
        listener(snapshot);
        return () => {};
      },
      refresh: vi.fn(async() => {}),
      runAction,
      dispose
    };

    const mountHost = document.createElement('div');
    document.body.append(mountHost);

    const handle = mountVueRegion({
      component: SettingsOverviewProfileHeader,
      target: mountHost,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        controller,
        t: (key) => key
      }
    });
    await nextTick();

    expect(mountHost.querySelector('[data-testid="settings-profile-name"]')?.textContent).toContain('Alice Tester');
    expect(mountHost.querySelector('[data-testid="settings-profile-status"]')?.textContent).toContain('Online');
    expect(mountHost.querySelector('[data-testid="settings-profile-phone"]')?.textContent).toContain('+1 555 123 4567');
    expect(mountHost.querySelector('[data-testid="settings-profile-username"]')?.textContent).toContain('@alice');
    expect(mountHost.querySelector('[data-testid="settings-profile-about"]')?.textContent).toContain('Building Ugram');

    // Open & close actions menu
    const moreBtn = mountHost.querySelector('[data-testid="settings-profile-more"]');
    expect(moreBtn).not.toBeNull();
    expect(mountHost.querySelector('[data-testid="settings-profile-menu"]')).toBeNull();

    moreBtn.click();
    await nextTick();
    expect(mountHost.querySelector('[data-testid="settings-profile-menu"]')).not.toBeNull();

    // Close menu via outside pointerdown
    document.body.dispatchEvent(new Event('pointerdown', {bubbles: true}));
    await nextTick();
    expect(mountHost.querySelector('[data-testid="settings-profile-menu"]')).toBeNull();

    // Click edit action
    mountHost.querySelector('[data-testid="settings-profile-edit"]').click();
    expect(runAction).toHaveBeenCalledWith('edit');

    handle.unmount();
    expect(dispose).toHaveBeenCalledTimes(1);
    guard.assertClean('SettingsOverviewProfileHeader');
  });

  it('mounts AboutAdPopup, FrozenPopup, NoForwardsPopup, ToggleReadDatePopup, MakePaidPopup, ReassignBoostPopup, and FloatingStarsBalance in PURE_VAPOR', async() => {
    const mountPopup = (component, props) => {
      const host = document.createElement('div');
      document.body.append(host);
      const handle = mountVueRegion({
        component,
        target: host,
        mode: VueRegionMode.PURE_VAPOR,
        props
      });
      return {host, handle};
    };

    // 1. AboutAdPopup
    {
      const onClose = vi.fn();
      const {host, handle} = mountPopup(AboutAdPopup, {onClose});
      await nextTick();
      expect(host.querySelector('[data-testid="about-ad-popup-content"]')).not.toBeNull();
      host.querySelector('[data-testid="about-ad-confirm"]').click();
      expect(onClose).toHaveBeenCalledTimes(1);
      handle.unmount();
      host.remove();
    }

    // 2. FrozenPopup
    {
      const onClose = vi.fn();
      const onAppeal = vi.fn();
      const {host, handle} = mountPopup(FrozenPopup, {
        username: 'spambot',
        untilDate: Date.now() + 86_400_000,
        onAppeal,
        onClose
      });
      await nextTick();
      expect(host.querySelector('[data-testid="frozen-popup-content"]')).not.toBeNull();
      host.querySelector('[data-testid="frozen-appeal-button"]').click();
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onAppeal).toHaveBeenCalledTimes(1);
      handle.unmount();
      host.remove();
    }

    // 3. NoForwardsPopup
    {
      const onClose = vi.fn();
      const onConfirm = vi.fn(async() => true);
      const {host, handle} = mountPopup(NoForwardsPopup, {onConfirm, onClose});
      await nextTick();
      expect(host.querySelector('[data-testid="no-forwards-popup-content"]')).not.toBeNull();
      host.querySelector('[data-testid="no-forwards-confirm"]').click();
      await nextTick();
      expect(onConfirm).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
      handle.unmount();
      host.remove();
    }

    // 4. ToggleReadDatePopup
    {
      const onPrimaryAction = vi.fn(async() => {});
      const onPremiumAction = vi.fn();
      const stickerContainer = document.createElement('div');
      stickerContainer.textContent = 'sticker';
      const {host, handle} = mountPopup(ToggleReadDatePopup, {
        details: {
          title1: 'ReadDateTitle1',
          text1: 'ReadDateText1',
          lockedText: 'ReadDateLocked',
          buttonText1: 'ReadDateButton1',
          title2: 'ReadDateTitle2',
          text2: 'ReadDateText2',
          buttonText2: 'ReadDateButton2'
        },
        titles: ['Alice', 'Alice'],
        isPremiumPurchaseBlocked: false,
        stickerContainer,
        onPrimaryAction,
        onPremiumAction
      });
      await nextTick();
      expect(host.querySelector('[data-testid="toggle-read-date-popup-content"]')).not.toBeNull();
      host.querySelector('[data-testid="toggle-read-date-primary"]').click();
      host.querySelector('[data-testid="toggle-read-date-premium"]').click();
      await nextTick();
      expect(onPrimaryAction).toHaveBeenCalledTimes(1);
      expect(onPremiumAction).toHaveBeenCalledTimes(1);
      handle.unmount();
      host.remove();
    }

    // 5. MakePaidPopup
    {
      const onSave = vi.fn();
      const hide = vi.fn();
      const requestClose = vi.fn();
      const {host, handle} = mountPopup(MakePaidPopup, {
        controller: {hide, requestClose},
        popupProps: {max: 2500, editingFrom: 50, onSave}
      });
      await nextTick();
      expect(host.querySelector('[data-testid="make-paid-popup-content"]')).not.toBeNull();
      const input = host.querySelector('[data-testid="make-paid-input"]');
      input.value = '150';
      input.dispatchEvent(new Event('input', {bubbles: true}));
      await nextTick();
      host.querySelector('[data-testid="make-paid-confirm"]').click();
      expect(onSave).toHaveBeenCalledWith(150);
      expect(hide).toHaveBeenCalledTimes(1);
      handle.unmount();
      host.remove();
    }

    // 6. ReassignBoostPopup
    {
      const hide = vi.fn();
      const hideWithCallback = vi.fn((cb) => cb?.());
      const {host, handle} = mountPopup(ReassignBoostPopup, {
        controller: {
          hide,
          hideWithCallback,
          managers: rootScope.managers,
          middleware: () => true
        },
        popupProps: {
          peerId: -100999,
          appConfig: {boosts_per_sent_gift: 3},
          myBoosts: {
            my_boosts: [
              {
                slot: 1,
                peer: {_: 'peerChannel', channel_id: 2001},
                expires: Math.floor(Date.now() / 1000) + 86_400,
                cooldown_until_date: 0
              }
            ]
          }
        }
      });
      await new Promise((resolveFn) => setTimeout(resolveFn, 10));
      await nextTick();
      expect(host.querySelector('[data-testid="reassign-boost-popup-content"]')).not.toBeNull();
      const row = host.querySelector('[data-testid="reassign-boost-row-1"]');
      expect(row).not.toBeNull();
      row.click();
      await nextTick();
      const confirmBtn = host.querySelector('[data-testid="reassign-boost-confirm"]');
      expect(confirmBtn.disabled).toBe(false);
      confirmBtn.click();
      await nextTick();
      expect(rootScope.managers.appBoostsManager.applyBoost).toHaveBeenCalledWith(-100999, [1]);
      handle.unmount();
      host.remove();
    }

    // 7. FloatingStarsBalance (stars + ton variants)
    {
      const {host, handle} = mountPopup(FloatingStarsBalance, {ton: false});
      await nextTick();
      const container = host.querySelector('[data-testid="floating-stars-balance"]');
      expect(container).not.toBeNull();
      expect(container.textContent).toContain('1250');
      container.querySelector('a[role="button"]').click();
      expect(popupCreateSpy).toHaveBeenCalledTimes(1);
      handle.unmount();
      host.remove();

      const {host: tonHost, handle: tonHandle} = mountPopup(FloatingStarsBalance, {ton: true});
      await nextTick();
      expect(tonHost.querySelector('[data-testid="floating-stars-balance"]')?.textContent).toContain('2.5');
      tonHandle.unmount();
      tonHost.remove();
    }

    guard.assertClean('Pure Vapor popups batch');
  });

  it('creates TopbarPlate with and without render callback and mounts createChatLivePlate cleanly', async() => {
    // Without render callback — must never throw `e.render is not a function`
    const plateWithoutRender = createTopbarPlate({modifier: 'test', height: 48});
    expect(plateWithoutRender.container.classList.contains('pinned-test')).toBe(true);
    expect(plateWithoutRender.isVisible()).toBe(false);
    plateWithoutRender.setHidden(false);
    expect(plateWithoutRender.isVisible()).toBe(true);
    plateWithoutRender.destroy();

    // With render callback
    const renderedContent = document.createElement('span');
    renderedContent.textContent = 'Pinned';
    const plateWithRender = createTopbarPlate({
      modifier: 'custom',
      height: 52,
      initiallyHidden: false,
      render: () => renderedContent
    });
    expect(plateWithRender.container.contains(renderedContent)).toBe(true);
    expect(plateWithRender.isVisible()).toBe(true);
    plateWithRender.destroy();

    // createChatLivePlate mounts TopbarLive.vue in PURE_VAPOR
    const topbar = {setFloating: vi.fn()};
    const livePlate = createChatLivePlate(topbar, {peerId: -100123}, rootScope.managers);
    expect(livePlate.container).toBeInstanceOf(HTMLElement);
    expect(livePlate.container.querySelector('[data-vue-mount-owner="chat-live-plate"]')).not.toBeNull();
    livePlate.setPeerId(-100456);
    await nextTick();
    livePlate.destroy();

    guard.assertClean('TopbarPlate + createChatLivePlate');
  });
});
