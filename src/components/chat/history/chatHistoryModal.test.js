import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import {mountVueRegion, VueRegionMode} from '@/vue';
import lang from '@/lang';

const mocks = vi.hoisted(() => ({
  buttonMenuCalls: [],
  toastNew: vi.fn(),
  confirmationPopup: vi.fn(),
  showExportDataPopup: vi.fn(),
  rootListeners: new Map(),
  rootDispatch: vi.fn(),
  rootDispatchSingle: vi.fn(),
  openChats: []
}));

vi.mock('vue', () => import('vue/dist/vue.runtime-with-vapor.esm-browser.js'));

vi.mock('@lib/rootScope', () => ({
  default: {
    managers: {},
    addEventListener: vi.fn((event, handler) => {
      if(!mocks.rootListeners.has(event)) {
        mocks.rootListeners.set(event, new Set());
      }
      mocks.rootListeners.get(event).add(handler);
    }),
    removeEventListener: vi.fn((event, handler) => {
      mocks.rootListeners.get(event)?.delete(handler);
    }),
    dispatchEvent: vi.fn((event, payload) => {
      mocks.rootDispatch(event, payload);
      for(const handler of mocks.rootListeners.get(event) || []) {
        handler(payload);
      }
    }),
    dispatchEventSingle: vi.fn((event, payload) => {
      mocks.rootDispatchSingle(event, payload);
    })
  }
}));

vi.mock('@lib/appImManager', () => ({
  default: {
    get chats() {
      return mocks.openChats;
    },
    get chat() {
      return mocks.openChats[0];
    }
  }
}));

vi.mock('@components/buttonMenu', () => ({
  default: vi.fn(async(options) => {
    mocks.buttonMenuCalls.push(options);
    const el = document.createElement('div');
    el.className = 'btn-menu';
    el._buttons = options.buttons;
    return el;
  })
}));

vi.mock('@components/toast', () => ({
  toastNew: mocks.toastNew
}));

vi.mock('@components/confirmationPopup', () => ({
  default: mocks.confirmationPopup
}));

vi.mock('@components/popups/exportData', () => ({
  showExportDataPopup: mocks.showExportDataPopup
}));

vi.mock('@components/chat/ugramHistory', () => ({
  invalidateUgramHistorySummaryCache: vi.fn()
}));

import ChatHistoryModal from '@components/chat/history/ChatHistoryModal.vue';
import {
  buildChatHistorySubmenuButtons,
  createChatHistorySubmenu,
  removeDeletedMessagesWithConfirmation,
  toggleDownloadFullHistory,
  toggleKeepFullHistory
} from '@components/chat/history/chatHistoryActions';
import {createChatHistoryModalController} from '@components/chat/history/chatHistoryModalController';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createI18nAdapter() {
  return {
    getSnapshot: () => ({isRTL: false}),
    subscribe: () => () => {},
    t: (key, args = []) => {
      let str = lang[key] || key;
      for(const arg of args) {
        str = str.replace('%s', String(arg));
      }
      return str;
    }
  };
}

function createMockDownloader(initial = {}) {
  const listeners = new Set();
  let status = {
    peerId: 1001,
    running: false,
    completed: false,
    cancelled: false,
    savedCount: 0,
    totalCount: 0,
    pagesFetched: 0,
    floodWaitUntil: 0,
    error: '',
    ...initial
  };
  const emit = (patch) => {
    status = {...status, ...patch};
    for(const listener of listeners) {
      listener({...status});
    }
  };
  return {
    start: vi.fn(async() => {
      emit({running: true, cancelled: false, completed: false, error: ''});
      return {...status};
    }),
    stop: vi.fn(async() => {
      emit({running: false, cancelled: true});
      return {...status};
    }),
    getStatus: vi.fn(() => ({...status})),
    subscribe: vi.fn((_peerId, listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }),
    emit,
    getListenerCount: () => listeners.size
  };
}

function createMockManagers(initialStats = {}) {
  const stats = {
    savedMessages: 42,
    deletedMessages: 3,
    editedMessages: 2,
    keepFullHistory: false,
    ...initialStats
  };
  return ((__m) => { mockBackend({history: {...__m.appUgramManager}}); return __m; })({
    stats,
    appUgramManager: {
      getPeerHistoryStats: vi.fn(async() => ({...stats})),
      isKeepFullChatHistory: vi.fn(async() => stats.keepFullHistory),
      setKeepFullChatHistory: vi.fn(async(_peerId, enabled) => {
        stats.keepFullHistory = Boolean(enabled);
        return stats.keepFullHistory;
      }),
      clearMessageDeletions: vi.fn(async() => {
        const count = stats.deletedMessages;
        stats.deletedMessages = 0;
        return count;
      }),
      clearMessageEdits: vi.fn(async() => {
        const count = stats.editedMessages;
        stats.editedMessages = 0;
        return count;
      }),
      clearPeerCachedMessages: vi.fn(async() => {
        const count = stats.savedMessages;
        stats.savedMessages = 0;
        return count;
      }),
      clearAllPeerSavedHistory: vi.fn(async() => {
        const prev = {
          deletedMessages: stats.deletedMessages,
          editedMessages: stats.editedMessages,
          savedMessages: stats.savedMessages
        };
        stats.deletedMessages = 0;
        stats.editedMessages = 0;
        stats.savedMessages = 0;
        return prev;
      })
    }
  });
}

const mounted = [];

function mountModal(props) {
  const target = document.createElement('div');
  document.body.append(target);
  const handle = mountVueRegion({
    component: ChatHistoryModal,
    mode: VueRegionMode.PURE_VAPOR,
    target,
    props
  });
  mounted.push({handle, target});
  return target;
}

beforeEach(() => {
  mocks.buttonMenuCalls.length = 0;
  mocks.toastNew.mockReset();
  mocks.confirmationPopup.mockReset();
  mocks.confirmationPopup.mockResolvedValue(true);
  mocks.showExportDataPopup.mockReset();
  mocks.rootListeners.clear();
  mocks.rootDispatch.mockReset();
  mocks.rootDispatchSingle.mockReset();
  mocks.openChats.length = 0;
});

afterEach(() => {
  mounted.splice(0).forEach(({handle, target}) => {
    handle.unmount();
    target.remove();
  });
  vi.restoreAllMocks();
});

describe('ChatHistoryModal SFC architecture & user-facing copy', () => {
  it('compiles ChatHistoryModal.vue as global Vapor + Pug with zero hardcoded hex colors or VDOM globals', () => {
    const filePath = resolve(process.cwd(), 'src/components/chat/history/ChatHistoryModal.vue');
    const source = readFileSync(filePath, 'utf8');
    const {descriptor, errors} = parse(source, {filename: filePath});

    expect(errors).toEqual([]);
    expect(Boolean(descriptor.scriptSetup)).toBe(true);
    expect(source).not.toMatch(/<script[^>]*\bvapor\b/);
    expect(descriptor.template?.lang).toBe('pug');
    expect(descriptor.template.content).not.toMatch(/\$slots\b|\$attrs\b|\$emit\s*\(/);

    const script = compileScript(descriptor, {id: 'chat-history-modal', vapor: true});
    expect(script.content).toContain('__vapor: true');

    const template = compileTemplate({
      filename: filePath,
      id: 'chat-history-modal',
      preprocessLang: 'pug',
      source: descriptor.template.content,
      vapor: true
    });
    expect(template.errors).toEqual([]);

    const styleContent = descriptor.styles.map((s) => s.content).join('\n');
    expect(styleContent).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it('uses clean human-friendly copy without internal tech names across ChatHistory and Ugram UI keys', () => {
    const checkedKeys = [
      'Ugram.Settings.Title',
      'Ugram.History.Show',
      'Ugram.Storage.Persisted',
      'Ugram.History.Section',
      'Ugram.History.KeepDeleted',
      'Ugram.History.KeepEdits',
      'Ugram.History.Clear',
      'Ugram.History.Cleared',
      'Ugram.Offline.UsingLocalHistory',
      'Ugram.Offline.SearchingLocalHistory',
      'Ugram.Offline.SyncRecentChats',
      ...Object.keys(lang).filter((key) => key.startsWith('ChatHistory.'))
    ];

    expect(checkedKeys.length).toBeGreaterThan(40);
    expect(lang['Ugram.Settings.Title']).toBe('Tools');
    expect(lang['Ugram.History.Show']).toBe('Message History');

    const forbidden = /\b(Ugram|IndexedDB|LocalVault|LocalCacheDb|syncer)\b/i;
    for(const key of checkedKeys) {
      expect(lang[key], `Missing lang key: ${key}`).toBeTruthy();
      expect(lang[key], `Forbidden jargon in ${key}`).not.toMatch(forbidden);
    }
  });
});

describe('chatHistoryActions submenu & live bubble cleanup', () => {
  it('builds dynamic submenu items reflecting download state, keepFullHistory, and non-zero cleanup counts', async() => {
    const managers = createMockManagers({
      savedMessages: 12,
      deletedMessages: 4,
      editedMessages: 0,
      keepFullHistory: true
    });
    const downloader = createMockDownloader({running: true, savedCount: 12});
    const openModal = vi.fn();

    const submenuEl = await createChatHistorySubmenu({
      peerId: 1001,
      managers,
      downloader,
      openModal
    }, {middleware: () => true});

    const texts = submenuEl._buttons.map((b) => b.text);
    expect(texts).toEqual([
      'ChatHistory.StopDownload',
      'ChatHistory.KeepFullActive',
      'ChatHistory.Export',
      'ChatHistory.RemoveDeleted',
      'ChatHistory.ClearOfflineCopy',
      'ChatHistory.Manage'
    ]);
    expect(submenuEl._buttons[0].icon).toBe('stop');
    expect(submenuEl._buttons[1].icon).toBe('checkround_filled');
    expect(submenuEl._buttons[2].separatorDown).toBe(true);
    expect(submenuEl._buttons[3].danger).toBe(true);

    submenuEl._buttons[submenuEl._buttons.length - 1].onClick();
    expect(openModal).toHaveBeenCalledWith(expect.objectContaining({peerId: 1001, managers, downloader}));
  });

  it('hides empty cleanup actions when all counts are zero', async() => {
    const managers = createMockManagers({
      savedMessages: 0,
      deletedMessages: 0,
      editedMessages: 0,
      keepFullHistory: false
    });
    const downloader = createMockDownloader({running: false});

    const submenuEl = await createChatHistorySubmenu({
      peerId: 1001,
      managers,
      downloader
    }, {middleware: () => true});

    expect(submenuEl._buttons.map((b) => b.text)).toEqual([
      'ChatHistory.DownloadFull',
      'ChatHistory.KeepFull',
      'ChatHistory.Export',
      'ChatHistory.Manage'
    ]);
  });

  it('confirms, clears deletions, purges open deleted bubbles, and toasts friendly confirmation', async() => {
    const peerId = 1001;
    const managers = createMockManagers({deletedMessages: 2});

    const bubble1 = document.createElement('div');
    bubble1.className = 'bubble is-ugram-deleted';
    bubble1.dataset.mid = '55';
    const bubble2 = document.createElement('div');
    bubble2.className = 'bubble is-ugram-deleted';
    bubble2.dataset.mid = '56';
    const chatInner = document.createElement('div');
    chatInner.append(bubble1, bubble2);
    const deleteMessagesByIds = vi.fn();
    const chat = {
      peerId,
      bubbles: {
        bubbles: {
          '1001_55': bubble1,
          '1001_56': bubble2
        },
        chatInner,
        deleteMessagesByIds
      }
    };

    const result = await removeDeletedMessagesWithConfirmation({
      peerId,
      count: 2,
      chat,
      managers
    });

    expect(result).toEqual({confirmed: true, removed: 2});
    expect(mocks.confirmationPopup).toHaveBeenCalledWith(expect.objectContaining({
      titleLangKey: 'ChatHistory.RemoveDeletedTitle',
      descriptionLangKey: 'ChatHistory.RemoveDeletedConfirm',
      descriptionLangArgs: [2]
    }));
    expect(managers.appUgramManager.clearMessageDeletions).toHaveBeenCalledWith(peerId);
    expect(deleteMessagesByIds).toHaveBeenCalledWith(['1001_55', '1001_56'], false);
    expect(mocks.rootDispatchSingle).toHaveBeenCalledWith('ugram_deletions_cleared', {
      peerId,
      mids: [55, 56]
    });
    expect(mocks.rootDispatch).toHaveBeenCalledWith('ugram_history_updated', {peerId});
    expect(mocks.toastNew).toHaveBeenCalledWith({
      langPackKey: 'ChatHistory.RemoveDeletedDone',
      langPackArguments: [2]
    });
  });

  it('does not delete when user cancels confirmation', async() => {
    const managers = createMockManagers({deletedMessages: 2});
    mocks.confirmationPopup.mockRejectedValueOnce(undefined);

    const result = await removeDeletedMessagesWithConfirmation({
      peerId: 1001,
      count: 2,
      managers
    });

    expect(result).toEqual({confirmed: false, removed: 0});
    expect(managers.appUgramManager.clearMessageDeletions).not.toHaveBeenCalled();
    expect(mocks.toastNew).not.toHaveBeenCalled();
  });

  it('toggles keepFullHistory and start/stop full history download with friendly toasts', async() => {
    const managers = createMockManagers({keepFullHistory: false});
    const downloader = createMockDownloader({running: false, savedCount: 0});

    const enabled = await toggleKeepFullHistory({peerId: 1001, managers});
    expect(enabled).toBe(true);
    expect(managers.appUgramManager.setKeepFullChatHistory).toHaveBeenCalledWith(1001, true);
    expect(mocks.toastNew).toHaveBeenCalledWith({langPackKey: 'ChatHistory.KeepFullEnabled'});

    await toggleDownloadFullHistory({peerId: 1001, managers, downloader});
    expect(downloader.start).toHaveBeenCalledWith(1001, {managers});
    expect(mocks.toastNew).toHaveBeenCalledWith({langPackKey: 'ChatHistory.DownloadStarted'});

    downloader.emit({running: true, savedCount: 25});
    await toggleDownloadFullHistory({peerId: 1001, managers, downloader});
    expect(downloader.stop).toHaveBeenCalledWith(1001);
    expect(mocks.toastNew).toHaveBeenCalledWith({
      langPackKey: 'ChatHistory.DownloadStopped',
      langPackArguments: [25]
    });
  });

  it('opens export popup with topic scope when threadId is set', async() => {
    const managers = createMockManagers();
    const buttons = await buildChatHistorySubmenuButtons({
      peerId: 1001,
      threadId: 99,
      managers,
      downloader: createMockDownloader()
    });
    const exportBtn = buttons.find((b) => b.text === 'ChatHistory.Export');
    await exportBtn.onClick();
    expect(mocks.showExportDataPopup).toHaveBeenCalledWith({
      peerId: 1001,
      threadId: 99,
      scope: 'topic',
      managers
    });
  });
});

describe('ChatHistoryModal Vapor runtime & controller', () => {
  it('renders stats, toggles keep full history, displays live download banner, and runs cleanup actions', async() => {
    const managers = createMockManagers({
      savedMessages: 120,
      deletedMessages: 5,
      editedMessages: 3,
      keepFullHistory: false
    });
    const downloader = createMockDownloader({running: false, savedCount: 0});
    const onClose = vi.fn();

    const controller = createChatHistoryModalController({
      peerId: 1001,
      managers,
      downloader,
      deps: {
        getPeerTitle: async() => 'Design Team'
      }
    });

    const host = mountModal({
      controller,
      onClose,
      i18nAdapter: createI18nAdapter()
    });

    await controller.load();
    await nextTick();

    expect(host.querySelector('[data-testid="chat-history-modal-title"]').textContent).toBe('Chat History');
    expect(host.querySelector('[data-testid="chat-history-modal-subtitle"]').textContent).toBe('Design Team');
    expect(host.querySelector('[data-testid="chat-history-stat-saved"]').textContent).toContain('120');
    expect(host.querySelector('[data-testid="chat-history-stat-deleted"]').textContent).toContain('5');
    expect(host.querySelector('[data-testid="chat-history-stat-edited"]').textContent).toContain('3');
    expect(host.querySelector('[data-testid="chat-history-download-banner"]')).toBeNull();

    // Toggle Keep Full History
    const keepSwitch = host.querySelector('[data-testid="chat-history-keep-full-switch"]');
    expect(keepSwitch.getAttribute('aria-checked')).toBe('false');
    keepSwitch.click();
    await vi.waitFor(() => {
      expect(host.querySelector('[data-testid="chat-history-keep-full-switch"]').getAttribute('aria-checked')).toBe('true');
    });
    expect(managers.appUgramManager.setKeepFullChatHistory).toHaveBeenCalledWith(1001, true);

    // Live download banner appears on downloader updates
    downloader.emit({running: true, savedCount: 47, totalCount: 200});
    await nextTick();
    expect(host.querySelector('[data-testid="chat-history-download-banner"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="chat-history-download-progress-text"]').textContent).toBe('Saving messages… (47 saved)');

    // Stop download via banner button
    host.querySelector('[data-testid="chat-history-stop-banner"]').click();
    await vi.waitFor(() => {
      expect(downloader.stop).toHaveBeenCalledWith(1001);
      expect(host.querySelector('[data-testid="chat-history-download-banner"]')).toBeNull();
    });

    // Permanently delete removed messages -> disables button once count drops to 0
    const removeDeletedBtn = host.querySelector('[data-testid="chat-history-remove-deleted-row"]');
    expect(removeDeletedBtn.disabled).toBe(false);
    removeDeletedBtn.click();
    await vi.waitFor(() => {
      expect(managers.appUgramManager.clearMessageDeletions).toHaveBeenCalledWith(1001);
      expect(host.querySelector('[data-testid="chat-history-remove-deleted-row"]').disabled).toBe(true);
    });

    // Clear edit history
    host.querySelector('[data-testid="chat-history-clear-edits-row"]').click();
    await vi.waitFor(() => {
      expect(managers.appUgramManager.clearMessageEdits).toHaveBeenCalledWith(1001);
      expect(host.querySelector('[data-testid="chat-history-clear-edits-row"]').disabled).toBe(true);
    });

    // Remove offline copy
    host.querySelector('[data-testid="chat-history-clear-offline-row"]').click();
    await vi.waitFor(() => {
      expect(managers.appUgramManager.clearPeerCachedMessages).toHaveBeenCalledWith(1001);
      expect(host.querySelector('[data-testid="chat-history-clear-offline-row"]').disabled).toBe(true);
      expect(host.querySelector('[data-testid="chat-history-clear-all-row"]').disabled).toBe(true);
    });

    // Unmount cleans up downloader subscription
    expect(downloader.getListenerCount()).toBe(1);
    mounted[0].handle.unmount();
    mounted[0].target.remove();
    mounted.length = 0;
    expect(downloader.getListenerCount()).toBe(0);
  });
});
