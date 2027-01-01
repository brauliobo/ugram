import fs from 'node:fs';
import path from 'node:path';
import {afterEach, describe, expect, it, vi} from 'vitest';

const mockApiManagerProxy = vi.hoisted(() => ({
  getChat: vi.fn(() => undefined),
  getUser: vi.fn(() => undefined),
  getPeer: vi.fn(() => undefined),
  getMessageByPeer: vi.fn(() => undefined),
  isForum: vi.fn(() => false),
  isBotforum: vi.fn(() => false),
  updateTabState: vi.fn(),
  getAppConfig: vi.fn(() => Promise.resolve({}))
}));

vi.hoisted(() => {
  if(typeof window !== 'undefined' && !window.matchMedia) {
    window.matchMedia = () => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    });
  }
});

vi.mock('@components/sidebarLeft', () => ({
  LEFT_COLUMN_ACTIVE_CLASSNAME: 'is-left-column-shown',
  default: {
    isCollapsed: () => false,
    sidebarEl: document.createElement('div')
  }
}));

vi.mock('@components/sidebarRight', () => ({
  RIGHT_COLUMN_ACTIVE_CLASSNAME: 'is-right-column-shown',
  default: {
    getTab: () => undefined,
    replaceSharedMediaTab: vi.fn(),
    sidebarEl: document.createElement('div')
  }
}));

vi.mock('@lib/apiManagerProxy', () => ({
  default: mockApiManagerProxy
}));

import {APP_TABS, AppImManager, MAX_CACHED_CHATS} from '@lib/appImManager';
import {findDialogListElement} from '@lib/appDialogsManager';
import {ChatType} from '@components/chat/chatType';
import LruCache from '@helpers/lruCache';
import {
  LocalCacheDb,
  applyQueryFilterAndSort,
  getLocalCacheDb,
  resetLocalCacheDbInstances
} from '@/ugram/storage/localCacheDb';
import {
  LOCAL_CACHE_HYDRATOR_DEFAULTS,
  clearAccountLocalCache,
  flushPendingSnapshots,
  persistDialogSnapshot,
  resetLocalCacheWorker,
  setLocalCacheWorkerFactory
} from '@/ugram/storage/localCacheHydrator';
import {handleLocalCacheWorkerMessage} from '@/ugram/storage/localCache.worker';
import {telegramRecordCodec} from '@/backends/telegram/storage/recordCodec';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createTrackedMemoryDriver() {
  const tables = {
    dialogs: new Map(),
    peers: new Map(),
    messages: new Map(),
    fullPeers: new Map(),
    forumTopics: new Map(),
    meta: new Map()
  };
  const keyField = (table) => (table === 'dialogs' || table === 'peers' || table === 'fullPeers' ? 'peer_id' : 'key');
  const stats = {
    putManyCalls: 0,
    deleteCalls: 0,
    deleteManyCalls: 0,
    getAllCalls: 0,
    clearCalls: 0
  };

  return {
    name: 'tracked-mem',
    stats,
    async put(table, record) {
      tables[table].set(String(record[keyField(table)]), record);
    },
    async putMany(table, records) {
      stats.putManyCalls += 1;
      for(const record of records) {
        tables[table].set(String(record[keyField(table)]), record);
      }
    },
    async get(table, key) {
      return tables[table].get(String(key));
    },
    async getAll(table) {
      stats.getAllCalls += 1;
      return Array.from(tables[table].values());
    },
    async delete(table, key) {
      stats.deleteCalls += 1;
      tables[table].delete(String(key));
    },
    async deleteMany(table, keys) {
      stats.deleteManyCalls += 1;
      for(const key of keys) {
        tables[table].delete(String(key));
      }
    },
    async clear(table) {
      stats.clearCalls += 1;
      if(table) {
        tables[table].clear();
      } else {
        Object.values(tables).forEach((m) => m.clear());
      }
    },
    async query(table, options) {
      return applyQueryFilterAndSort(Array.from(tables[table].values()), options);
    },
    async close() {}
  };
}

function createImHarness({
  getPeerMigratedTo = vi.fn(() => new Promise(() => {})),
  bgReadyPromise = new Promise(() => {}),
  chatSetPeer = vi.fn(() => Promise.resolve({cached: true, promise: Promise.resolve()}))
} = {}) {
  const manager = Object.create(AppImManager.prototype);
  const container = document.createElement('div');
  container.className = 'chat tabs-tab';
  const chatsContainer = document.createElement('div');
  chatsContainer.append(container);

  const chat = {
    peerId: 0,
    type: ChatType.Chat,
    inited: false,
    container,
    setPeer: chatSetPeer,
    beforeDestroy: vi.fn(),
    destroy: vi.fn()
  };

  manager.chats = [chat];
  manager.chatsContainer = chatsContainer;
  manager.chatPositions = {};
  manager.tabId = APP_TABS.CHATLIST;
  manager.prevTab = undefined;
  manager.log = {error: vi.fn(), warn: vi.fn()};
  mockBackend({
    files: {setQueueId: vi.fn()},
    peers: {getPeerMigratedTo}
  });
  manager.managers = {
    apiFileManager: {setQueueId: vi.fn()},
    appPeersManager: {getPeerMigratedTo}
  };
  manager.appChatBackground = {
    getReadyPromise: vi.fn(() => bgReadyPromise)
  };
  manager.dispatchEvent = vi.fn();
  manager.saveChatPosition = vi.fn();
  manager.selectTab = vi.fn((tabId) => {
    manager.tabId = tabId;
  });
  manager.chatsSelectTab = vi.fn((targetChat) => {
    if(manager.prevTab) {
      manager.prevTab.classList.remove('active');
    }
    targetChat.container.classList.add('active');
    manager.prevTab = targetChat.container;
  });
  manager.warmChats = new LruCache({
    maxSize: MAX_CACHED_CHATS,
    onEvict: (_key, warmChat) => manager.destroyWarmChatInstance(warmChat)
  });

  return {manager, chat, getPeerMigratedTo};
}

describe('Chat click unblocking & LocalCache Worker offloading', () => {
  afterEach(async() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    mockApiManagerProxy.getChat.mockReset().mockReturnValue(undefined);
    mockApiManagerProxy.getPeer.mockReset().mockReturnValue(undefined);
    setLocalCacheWorkerFactory(null);
    resetLocalCacheWorker();
    await resetLocalCacheDbInstances();
  });

  describe('AppImManager.setPeer non-blocking chat open', () => {
    it('opens a user chat immediately without calling slow worker getPeerMigratedTo or waiting on hanging background', async() => {
      vi.useFakeTimers();
      const {manager, chat, getPeerMigratedTo} = createImHarness({
        getPeerMigratedTo: vi.fn(() => new Promise(() => {})),
        bgReadyPromise: new Promise(() => {})
      });

      const setPeerPromise = manager.setPeer({peerId: 12345});
      await setPeerPromise;

      // Never blocked on worker RPC for user peer
      expect(getPeerMigratedTo).not.toHaveBeenCalled();
      expect(chat.setPeer).toHaveBeenCalledTimes(1);
      expect(chat.setPeer.mock.calls[0][0].peerId).toBe(12345);

      // Advance past the 60ms background race + 0ms tab select timers
      await vi.advanceTimersByTimeAsync(80);
      expect(manager.chatsSelectTab).toHaveBeenCalledWith(chat, undefined);
      expect(manager.selectTab).toHaveBeenCalledWith(APP_TABS.CHAT, undefined);
      expect(chat.container.classList.contains('active')).toBe(true);
    });

    it('resolves cached chat migration synchronously without worker RPC', async() => {
      mockApiManagerProxy.getChat.mockReturnValue({
        _: 'chat',
        id: 555,
        pFlags: {deactivated: true},
        migrated_to: {_: 'inputChannel', channel_id: 999}
      });

      const getPeerMigratedTo = vi.fn(() => new Promise(() => {}));
      const {manager} = createImHarness({getPeerMigratedTo});

      const resolved = await manager.resolvePeerMigratedTo(-555);
      expect(getPeerMigratedTo).not.toHaveBeenCalled();
      expect(resolved).toBe(-999);
    });

    it('falls through on uncached group chat when worker getPeerMigratedTo hangs', async() => {
      vi.useFakeTimers();
      const getPeerMigratedTo = vi.fn(() => new Promise(() => {}));
      const {manager} = createImHarness({getPeerMigratedTo});

      const promise = manager.resolvePeerMigratedTo(-777);
      await vi.advanceTimersByTimeAsync(160);
      const resolved = await promise;

      expect(getPeerMigratedTo).toHaveBeenCalledWith(-777);
      expect(resolved).toBe(-777);
    });

    it('activates chat tab via fallback timer even if chat.setPeer is slow', async() => {
      vi.useFakeTimers();
      const neverSettlingSetPeer = vi.fn(() => new Promise(() => {}));
      const {manager, chat} = createImHarness({
        chatSetPeer: neverSettlingSetPeer
      });

      void manager.setPeer({peerId: 42});
      await vi.advanceTimersByTimeAsync(140);

      expect(manager.selectTab).toHaveBeenCalledWith(APP_TABS.CHAT, undefined);
      expect(manager.chatsSelectTab).toHaveBeenCalledWith(chat, undefined);
    });
  });

  describe('findDialogListElement robustness', () => {
    it('resolves the dialog row with data-peer-id even when clicking an inner <a> tag', () => {
      const row = document.createElement('a');
      row.className = 'row chatlist-chat';
      row.dataset.peerId = '4242';
      const innerLink = document.createElement('a');
      innerLink.textContent = 'preview link';
      const span = document.createElement('span');
      innerLink.append(span);
      row.append(innerLink);

      expect(findDialogListElement(span)).toBe(row);
      expect(findDialogListElement(innerLink)).toBe(row);
    });
  });

  describe('LocalCacheHydrator write coalescing & throttled pruning', () => {
    it('coalesces 100 rapid dialog updates into a single background batch and throttles prune()', async() => {
      vi.useFakeTimers();
      const driver = createTrackedMemoryDriver();
      const db = new LocalCacheDb({accountNumber: 1, driver, codec: telegramRecordCodec});
      const pruneSpy = vi.spyOn(db, 'prune');

      // Simulate 100 rapid dialog writes spaced 10ms apart during login sync
      for(let i = 1; i <= 100; ++i) {
        persistDialogSnapshot({
          accountNumber: 1,
          db,
          dialogs: [{_: 'dialog', peerId: i, folder_id: 0, index_0: 1000 + i}]
        });
        await vi.advanceTimersByTimeAsync(10);
      }

      // Still inside the 1500ms trailing debounce window — zero DB writes yet!
      expect(driver.stats.putManyCalls).toBe(0);

      // Advance past the trailing debounce window -> single coalesced flush
      await vi.advanceTimersByTimeAsync(LOCAL_CACHE_HYDRATOR_DEFAULTS.coalesceDebounceMs + 50);
      expect(driver.stats.putManyCalls).toBe(1);
      expect(pruneSpy).toHaveBeenCalledTimes(1);

      // Another 120 rapid writes within 30s -> flushes in 1 batch, but prune is throttled!
      for(let i = 101; i <= 220; ++i) {
        persistDialogSnapshot({
          accountNumber: 1,
          db,
          dialogs: [{_: 'dialog', peerId: i, folder_id: 0, index_0: 1000 + i}]
        });
      }
      await vi.advanceTimersByTimeAsync(LOCAL_CACHE_HYDRATOR_DEFAULTS.coalesceDebounceMs + 50);
      expect(driver.stats.putManyCalls).toBe(2);
      expect(pruneSpy).toHaveBeenCalledTimes(1);

      // After 30s interval elapses, next burst past threshold runs prune again
      await vi.advanceTimersByTimeAsync(LOCAL_CACHE_HYDRATOR_DEFAULTS.pruneMinIntervalMs + 100);
      for(let i = 221; i <= 330; ++i) {
        persistDialogSnapshot({
          accountNumber: 1,
          db,
          dialogs: [{_: 'dialog', peerId: i, folder_id: 0, index_0: 1000 + i}]
        });
      }
      await vi.advanceTimersByTimeAsync(LOCAL_CACHE_HYDRATOR_DEFAULTS.coalesceDebounceMs + 50);
      expect(pruneSpy).toHaveBeenCalledTimes(2);
    });

    it('prunes excess rows using a single batched deleteMany call per table instead of N deletes', async() => {
      const driver = createTrackedMemoryDriver();
      const db = new LocalCacheDb({
        accountNumber: 1,
        driver,
        codec: telegramRecordCodec,
        limits: {maxDialogs: 5, maxPeers: 5, maxMessagesPerChat: 2, maxMessageChats: 2}
      });

      const dialogs = [];
      for(let i = 1; i <= 20; ++i) {
        dialogs.push({folder_id: 0, peer_id: String(i), index_key: i, updated_at: i, payload: {peerId: i}});
      }
      await db.putMany('dialogs', dialogs);

      const res = await db.prune();
      expect(res.prunedDialogs).toBe(15);
      expect(driver.stats.deleteManyCalls).toBe(1);
      expect(driver.stats.deleteCalls).toBe(0);
    });
  });

  describe('Dedicated LocalCache Worker offload & graceful fallback', () => {
    it('routes flush and clear through the dedicated worker protocol', async() => {
      const received = [];
      setLocalCacheWorkerFactory(() => {
        const listeners = new Map();
        return {
          addEventListener(type, fn) {
            listeners.set(type, fn);
          },
          postMessage(msg) {
            received.push(msg);
            Promise.resolve().then(() => {
              listeners.get('message')?.({
                data: {
                  id: msg.id,
                  ok: true,
                  result: msg.type === 'clear' ?
                    true :
                    {
                      flushed: true,
                      dialogs: msg.payload.dialogs.length,
                      peers: msg.payload.peers.length,
                      messages: msg.payload.messages.length,
                      deletedDialogs: msg.payload.deletedDialogs.length
                    }
                }
              });
            });
          },
          terminate: vi.fn()
        };
      });

      getLocalCacheDb(2, {codec: telegramRecordCodec});
      persistDialogSnapshot({
        accountNumber: 2,
        dialogs: [{_: 'dialog', peerId: 77, folder_id: 0, index_0: 500}]
      });
      const flushRes = await flushPendingSnapshots(2);
      expect(flushRes.flushed).toBe(true);
      expect(flushRes.offloaded).toBe(true);
      expect(flushRes.dialogs).toBe(1);
      expect(received[0].type).toBe('flush');
      expect(received[0].accountNumber).toBe(2);

      const cleared = await clearAccountLocalCache(2);
      expect(cleared).toBe(true);
      expect(received[1].type).toBe('clear');
    });

    it('falls back to direct LocalCacheDb cleanly when worker creation throws', async() => {
      setLocalCacheWorkerFactory(() => {
        throw new Error('Workers disabled in this context');
      });

      getLocalCacheDb(3, {codec: telegramRecordCodec});
      const result = await persistDialogSnapshot({
        accountNumber: 3,
        immediate: true,
        dialogs: [{_: 'dialog', peerId: 88, folder_id: 0, index_0: 600}]
      });
      expect(result.flushed).toBe(true);
      expect(result.offloaded).toBe(false);
    });

    it('executes handleLocalCacheWorkerMessage for flush, prune, clear, and unknown ops', async() => {
      const initRes = await handleLocalCacheWorkerMessage({
        id: 0,
        type: 'init',
        accountNumber: 4,
        payload: {provider: 'telegram'}
      });
      expect(initRes.ok).toBe(true);

      const flushRes = await handleLocalCacheWorkerMessage({
        id: 1,
        type: 'flush',
        accountNumber: 4,
        payload: {
          dialogs: [{folder_id: 0, peer_id: '10', index_key: 100, payload: {peerId: 10}}],
          peers: [{peer_id: '10', payload: {id: 10}}],
          messages: [],
          deletedDialogs: [],
          shouldPrune: false
        }
      });
      expect(flushRes.ok).toBe(true);
      expect(flushRes.result.dialogs).toBe(1);

      const clearRes = await handleLocalCacheWorkerMessage({id: 2, type: 'clear', accountNumber: 4});
      expect(clearRes).toEqual({id: 2, ok: true, result: true});

      const unknownRes = await handleLocalCacheWorkerMessage({id: 3, type: 'bogus', accountNumber: 4});
      expect(unknownRes.ok).toBe(false);
    });
  });

  describe('loadState.js worker safety', () => {
    it('does not statically import browser-only UI stores at top level', () => {
      const source = fs.readFileSync(
        path.resolve('src/lib/appManagers/utils/state/loadState.js'),
        'utf8'
      );
      expect(source).not.toMatch(/^import\s+.*from\s+['"]@stores\/peers['"]/m);
      expect(source).not.toMatch(/^import\s+.*from\s+['"]@stores\/dialogs['"]/m);
    });
  });
});
