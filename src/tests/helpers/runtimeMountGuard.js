import {vi} from 'vitest';
import {mockBackend} from '@/tests/helpers/mockBackend';

const IGNORED_JSDOM_PATTERNS = [
  /Not implemented:\s*HTMLCanvasElement/i,
  /Not implemented:\s*navigation/i,
  /Not implemented:\s*window\.scrollTo/i,
  /You are running a development build of Vue/i,
  /\[NC\]\s+(?:push|onItemAdded|onItemDeleted|popstate)/
];

const STRICT_ERROR_PATTERNS = [
  /\bReferenceError\b/,
  /\bTypeError\b/,
  /\bSyntaxError\b/,
  /\bDataCloneError\b/,
  /\[Vue warn\]/,
  /Cannot access ['"`]?\w+['"`]? before initialization/,
  /is not a function/,
  /could not be cloned/i
];

function formatArg(arg) {
  if(arg instanceof Error) {
    return `${arg.name}: ${arg.message}`;
  }
  if(typeof arg === 'string') {
    return arg;
  }
  try {
    return JSON.stringify(arg);
  } catch{
    return String(arg);
  }
}

function formatArgs(args) {
  return args.map(formatArg).join(' ');
}

function isIgnoredNoise(message, extraIgnoredPatterns = []) {
  if(STRICT_ERROR_PATTERNS.some((pattern) => pattern.test(message))) {
    return false;
  }
  const patterns = [...IGNORED_JSDOM_PATTERNS, ...extraIgnoredPatterns];
  return patterns.some((pattern) => pattern.test(message));
}

export function stubJsdomBrowserGlobals() {
  if(typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: false,
      media: '',
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {}
    })));
  }

  if(typeof globalThis.Worker === 'undefined') {
    vi.stubGlobal('Worker', class MockWorker {
      addEventListener() {}
      removeEventListener() {}
      postMessage() {}
      terminate() {}
    });
  }

  if(typeof globalThis.SharedWorker === 'undefined') {
    vi.stubGlobal('SharedWorker', class MockSharedWorker {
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
  }

  if(typeof globalThis.ResizeObserver === 'undefined') {
    vi.stubGlobal('ResizeObserver', class MockResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
  }

  if(typeof globalThis.IntersectionObserver === 'undefined') {
    vi.stubGlobal('IntersectionObserver', class MockIntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    });
  }
}

export function createRuntimeMountGuard(options = {}) {
  const ignorePatterns = options.ignorePatterns || [];
  const entries = [];
  let active = false;
  let errorSpy;
  let warnSpy;
  let onWindowError;
  let onUnhandledRejection;

  const record = (kind, message) => {
    if(isIgnoredNoise(message, ignorePatterns)) {
      return;
    }
    entries.push({kind, message});
  };

  return {
    start() {
      if(active) return;
      active = true;
      entries.length = 0;

      errorSpy = vi.spyOn(console, 'error').mockImplementation((...args) => {
        record('console.error', formatArgs(args));
      });

      warnSpy = vi.spyOn(console, 'warn').mockImplementation((...args) => {
        record('console.warn', formatArgs(args));
      });

      onWindowError = (event) => {
        const message = event.error ? formatArg(event.error) : String(event.message || 'Unknown window error');
        record('window.error', message);
      };

      onUnhandledRejection = (event) => {
        const message = formatArg(event.reason);
        record('unhandledrejection', message);
      };

      window.addEventListener('error', onWindowError);
      window.addEventListener('unhandledrejection', onUnhandledRejection);
    },

    stop() {
      if(!active) return;
      active = false;
      errorSpy?.mockRestore();
      warnSpy?.mockRestore();
      errorSpy = undefined;
      warnSpy = undefined;
      if(onWindowError) {
        window.removeEventListener('error', onWindowError);
        onWindowError = undefined;
      }
      if(onUnhandledRejection) {
        window.removeEventListener('unhandledrejection', onUnhandledRejection);
        onUnhandledRejection = undefined;
      }
    },

    reset() {
      entries.length = 0;
    },

    getEntries() {
      return entries.slice();
    },

    getErrors() {
      return entries.filter((entry) => entry.kind !== 'console.warn');
    },

    getWarnings() {
      return entries.filter((entry) => entry.kind === 'console.warn');
    },

    assertClean(contextLabel = 'runtime mount') {
      if(!entries.length) return;
      const details = entries.map((entry, idx) => `  ${idx + 1}. [${entry.kind}] ${entry.message}`).join('\n');
      throw new Error(`Expected zero runtime errors/warnings during ${contextLabel}, but captured ${entries.length}:\n${details}`);
    }
  };
}

export function createMockRootScopeManagers(overrides = {}) {
  const defaults = {
    apiManager: {
      getConfig: vi.fn(async() => ({message_length_max: 4096})),
      getAppConfig: vi.fn(async() => ({
        ton_usd_rate: 5.5,
        boosts_per_sent_gift: 3,
        freeze_appeal_url: 'https://t.me/spambot'
      })),
      getLimit: vi.fn(async() => 10),
      invokeApi: vi.fn(async() => ({}))
    },
    dialogsStorage: {
      getDialogs: vi.fn(async({filterId, query} = {}) => {
        if(filterId !== undefined && filterId !== 0) {
          return {dialogs: [], isEnd: true};
        }
        const all = [
          {peerId: 1001, index_0: 300},
          {peerId: -5005, index_0: 200}
        ];
        if(query) {
          const lower = String(query).toLowerCase();
          return {
            dialogs: all.filter((d) => {
              const label = d.peerId > 0 ? `user ${d.peerId}` : `chat ${Math.abs(d.peerId)}`;
              return label.includes(lower);
            }),
            isEnd: true
          };
        }
        return {dialogs: all, isEnd: true};
      }),
      getFolderDialogs: vi.fn(async() => []),
      getDialogOnly: vi.fn(async() => undefined)
    },
    filtersStorage: {
      getDialogFilters: vi.fn(async() => []),
      getSuggestedDialogsFilters: vi.fn(async() => []),
      createDialogFilter: vi.fn(async() => undefined),
      updateDialogFiltersOrder: vi.fn(async() => undefined)
    },
    appPeersManager: {
      getPeer: vi.fn(async(peerId) => ({
        _: peerId > 0 ? 'user' : 'channel',
        id: Math.abs(peerId),
        first_name: peerId > 0 ? `User ${peerId}` : undefined,
        title: peerId < 0 ? `Chat ${Math.abs(peerId)}` : undefined,
        pFlags: {}
      })),
      getPeerUsername: vi.fn(async() => 'example'),
      canManageDirectMessages: vi.fn(async() => false),
      isMonoforum: vi.fn(async() => false),
      isAnyGroup: vi.fn(async() => false),
      isBroadcast: vi.fn(async() => false),
      isChannel: vi.fn(async(peerId) => peerId < 0)
    },
    appUsersManager: {
      getContactsPeerIds: vi.fn(async() => [2002]),
      searchContacts: vi.fn(async(query) => {
        if(query && String(query).toLowerCase().includes('5005')) {
          return {my_results: [-5005], results: []};
        }
        return {my_results: [], results: []};
      }),
      getSelf: vi.fn(async() => ({
        _: 'user',
        id: 1001,
        first_name: 'Alice',
        last_name: 'Tester',
        username: 'alice',
        phone: '15551234567',
        pFlags: {self: true}
      })),
      getUser: vi.fn(async(userId) => ({
        _: 'user',
        id: userId,
        first_name: `User ${userId}`,
        pFlags: {}
      })),
      resolveUsername: vi.fn(async() => ({_: 'user', id: 777000, first_name: 'SpamBot', pFlags: {}}))
    },
    appMessagesManager: {
      getMessageByPeer: vi.fn(async() => ({_: 'message', id: 10, message: 'hello', pFlags: {post: true}})),
      getHistory: vi.fn(async() => ({messages: [], isEnd: {top: true, bottom: true}}))
    },
    appEmojiManager: {
      getEmojiGroups: vi.fn(async() => []),
      getRecentEmojis: vi.fn(async() => []),
      searchEmojis: vi.fn(async() => [])
    },
    appStickersManager: {
      getStickerSet: vi.fn(async() => undefined),
      getRecentStickers: vi.fn(async() => []),
      getAllStickers: vi.fn(async() => ({sets: []}))
    },
    appThemesManager: {
      getTheme: vi.fn(async() => undefined)
    },
    appProfileManager: {
      getProfile: vi.fn(async() => ({_: 'userFull', about: 'Bio text', pFlags: {}})),
      getProfileByPeerId: vi.fn(async() => ({_: 'channelFull', pFlags: {}})),
      getChannelFull: vi.fn(async() => ({_: 'channelFull', pFlags: {}}))
    },
    appBoostsManager: {
      applyBoost: vi.fn(async() => ({_: 'premium.myBoosts', my_boosts: [], chats: [], users: []})),
      getMyBoosts: vi.fn(async() => ({_: 'premium.myBoosts', my_boosts: [], chats: [], users: []}))
    },
    appChatsManager: {
      getChat: vi.fn(async(chatId) => ({_: 'channel', id: chatId, title: `Channel ${chatId}`, pFlags: {}}))
    },
    appGroupCallsManager: {
      getGroupCallFull: vi.fn(async() => undefined)
    }
  };

  const merged = {};
  const allKeys = new Set([...Object.keys(defaults), ...Object.keys(overrides)]);
  for(const key of allKeys) {
    const base = defaults[key];
    const override = overrides[key];
    if(base && override && typeof base === 'object' && typeof override === 'object') {
      merged[key] = {...base, ...override};
    } else {
      merged[key] = override !== undefined ? override : base;
    }
  }
  return merged;
}

export function installMockRootScopeManagers(rootScope, overrides = {}, options = {}) {
  const origManagers = rootScope.managers;
  const origMyId = rootScope.myId;
  const origPremium = rootScope.premium;

  const merged = createMockRootScopeManagers(overrides);
  rootScope.managers = merged;
  const restoreBackend = mockBackend({
    dialogs: {...merged.dialogsStorage, ...merged.filtersStorage},
    peers: merged.appPeersManager,
    users: merged.appUsersManager,
    messages: merged.appMessagesManager,
    stickers: {...merged.appEmojiManager, ...merged.appStickersManager},
    settings: merged.appThemesManager,
    profile: merged.appProfileManager,
    payments: merged.appBoostsManager,
    chats: merged.appChatsManager,
    calls: merged.appGroupCallsManager,
    session: {...merged.apiManager, ...merged.rootScope}
  });
  if(options.myId !== undefined) {
    rootScope.myId = options.myId;
  }
  if(options.premium !== undefined) {
    rootScope.premium = options.premium;
  }

  return () => {
    restoreBackend();
    rootScope.managers = origManagers;
    rootScope.myId = origMyId;
    rootScope.premium = origPremium;
  };
}
