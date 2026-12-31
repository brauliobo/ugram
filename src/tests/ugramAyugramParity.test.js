import {readFileSync} from 'fs';
import {resolve} from 'path';
import {describe, expect, test, vi} from 'vitest';

vi.mock('@lib/mainWorker/mainMessagePort', () => ({
  default: {
    getInstance: () => ({invokeVoid: vi.fn()})
  }
}));

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getChat: () => undefined,
    getUser: () => undefined,
    getPeer: () => undefined,
    getMessageByPeer: () => undefined,
    isForum: () => false,
    isBotforum: () => false,
    updateTabState: () => {},
    getAppConfig: () => Promise.resolve({})
  }
}));

import {SETTINGS_INIT} from '@config/state';
import copy from '@helpers/object/copy';
import {joinDeepPath} from '@helpers/object/setDeepProperty';
import globalRootScope, {RootScope} from '@lib/rootScope';
import AppStateManager from '@lib/appManagers/appStateManager';
import {AppMessagesManager} from '@lib/appManagers/appMessagesManager';
import AppStoriesManager from '@lib/appManagers/appStoriesManager';
import {AppUsersManager} from '@lib/appManagers/appUsersManager';
import AppUgramManager from '@/ugram/appManagers/appUgramManager';
import LocalVault from '@/ugram/storage/localVault';
import {mergePreservedHistory} from '@/ugram/features/messageHistory';
import {createShadowHideRule, matchesShadowHide} from '@/ugram/features/shadowHide';
import {applyUgramHistoryBadge, decorateUgramHistoryBadge, decorateUgramShadowHide, markBubbleUgramDeleted} from '@components/chat/ugramHistory';
import {setAppSettingsSilent} from '@stores/appSettings';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createMemoryBackedStorage() {
  const persisted = new Map();
  const cache = {};
  return {
    persisted,
    getCache: () => cache,
    get: async(key) => persisted.get(key),
    set: async(obj) => {
      for(const key in obj) {
        cache[key] = copy(obj[key]);
        persisted.set(key, copy(obj[key]));
      }
    },
    delete: async(key) => {
      delete cache[key];
      persisted.delete(key);
    },
    getAllEntries: async() => Array.from(persisted.entries()).map(([k, v]) => [k, copy(v)]),
    getAllKeys: async() => Array.from(persisted.keys())
  };
}

function createUgramManager(storage, settings = copy(SETTINGS_INIT.ugram)) {
  const manager = new AppUgramManager();
  manager.vault = new LocalVault(1, 'records', storage);
  manager.setSettings(settings);
  return manager;
}

describe('ugram AyuGram parity — settings propagation', () => {
  test('AppStateManager.setByKey immediately updates AppUgramManager even with a separate per-account rootScope', () => {
    const stateManager = new AppStateManager(1);
    stateManager.state = {settings: copy(SETTINGS_INIT)};
    stateManager.pushToState = vi.fn().mockResolvedValue(undefined);

    const perAccountRootScope = new RootScope();
    const ugramManager = new AppUgramManager();
    ugramManager.accountNumber = 1;
    ugramManager.appStateManager = stateManager;
    ugramManager.rootScope = perAccountRootScope;
    ugramManager.after();

    expect(ugramManager.shouldKeepDeletedMessages()).toBe(true);
    expect(ugramManager.shouldKeepEditHistory()).toBe(true);
    expect(ugramManager.shouldSuppressReadReceipts()).toBe(false);

    // AppStateManager dispatches settings_updated on the global rootScope singleton,
    // not on the per-account managers.rootScope.
    stateManager.setByKey(joinDeepPath('settings', 'ugram', 'history', 'keepDeletedMessages'), false);
    expect(ugramManager.shouldKeepDeletedMessages()).toBe(false);
    stateManager.setByKey(joinDeepPath('settings', 'ugram', 'history', 'keepDeletedMessages'), true);
    stateManager.setByKey(joinDeepPath('settings', 'ugram', 'ghostMode', 'hideReadReceipts'), true);
    stateManager.setByKey(joinDeepPath('settings', 'ugram', 'ghostMode', 'hideTyping'), true);
    stateManager.setByKey(joinDeepPath('settings', 'ugram', 'ghostMode', 'hideStories'), true);
    stateManager.setByKey(joinDeepPath('settings', 'ugram', 'ghostMode', 'hideOnline'), true);
    stateManager.setByKey(joinDeepPath('settings', 'ugram', 'messageTools', 'translationProvider'), 'local');

    expect(ugramManager.shouldKeepDeletedMessages()).toBe(true);
    expect(ugramManager.shouldSuppressReadReceipts()).toBe(true);
    expect(ugramManager.shouldSuppressTyping({_: 'sendMessageTypingAction'})).toBe(true);
    expect(ugramManager.shouldSuppressStoryViews()).toBe(true);
    expect(ugramManager.shouldSuppressOnline()).toBe(true);
    expect(ugramManager.usesLocalTranslation()).toBe(true);

    // Turning them back off takes effect immediately as well.
    stateManager.setByKey(joinDeepPath('settings', 'ugram', 'ghostMode', 'hideReadReceipts'), false);
    expect(ugramManager.shouldSuppressReadReceipts()).toBe(false);
    expect(perAccountRootScope).not.toBe(globalRootScope);
  });

  test('PrivacyAndSecurityTab shadow-hide rule toggle renders as a checkbox input', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/components/vueTabs/PrivacyAndSecurityTab.vue'),
      'utf8'
    );
    expect(source).toContain('input.checkbox-field-input(type="checkbox" :data-testid="\'ugram-filter-rule-toggle-\' + rule.id"');
  });
});

describe('ugram AyuGram parity — deletion preservation & reload durability', () => {
  test('persists full deleted message snapshot in LocalVault and survives reload', async() => {
    const backing = createMemoryBackedStorage();
    const enabledSettings = {
      ...copy(SETTINGS_INIT.ugram),
      history: {keepDeletedMessages: true, keepEditHistory: true, retentionDays: 30}
    };
    const ugramManager = createUgramManager(backing, enabledSettings);

    const originalMessage = {
      _: 'message',
      id: 42,
      mid: 42,
      peerId: 1001,
      from_id: {_: 'peerUser', user_id: 777},
      fromId: 777,
      date: 1700000000,
      message: 'Secret message before deletion',
      entities: [{_: 'messageEntityBold', offset: 0, length: 6}],
      media: {_: 'messageMediaPhoto', photo: {_: 'photo', id: 'p1'}},
      reply_to: {_: 'messageReplyHeader', reply_to_msg_id: 40},
      pFlags: {}
    };

    await ugramManager.recordMessageDeletions(1001, [{mid: 42, message: originalMessage}]);

    // Simulate a full page reload with a brand new AppUgramManager reading from the same LocalVault store.
    const reloadedManager = createUgramManager(backing, enabledSettings);
    const [summaryA, summaryB, preserved] = await Promise.all([
      reloadedManager.getMessageHistorySummary(1001, 42),
      reloadedManager.getMessageHistorySummary(1001, 42),
      reloadedManager.getPreservedMessages(1001)
    ]);

    expect(summaryA).toEqual({edits: 0, deletions: 1});
    expect(summaryB).toEqual({edits: 0, deletions: 1});
    expect(preserved).toHaveLength(1);
    expect(preserved[0]).toMatchObject({
      mid: 42,
      peerId: 1001,
      fromId: 777,
      date: 1700000000,
      message: 'Secret message before deletion',
      entities: [{_: 'messageEntityBold', offset: 0, length: 6}],
      media: {_: 'messageMediaPhoto', photo: {_: 'photo', id: 'p1'}},
      reply_to: {_: 'messageReplyHeader', reply_to_msg_id: 40}
    });
  });

  test('does not persist deletions when keepDeletedMessages is disabled', async() => {
    const backing = createMemoryBackedStorage();
    const disabledSettings = {
      ...copy(SETTINGS_INIT.ugram),
      history: {...copy(SETTINGS_INIT.ugram.history), keepDeletedMessages: false}
    };
    const ugramManager = createUgramManager(backing, disabledSettings);

    await ugramManager.recordMessageDeletions(1001, [{
      mid: 99,
      message: {_: 'message', id: 99, mid: 99, peerId: 1001, message: 'ephemeral'}
    }]);

    expect(await ugramManager.getPreservedMessages(1001)).toEqual([]);
  });

  test('unlimited retention (retentionDays = 0) never prunes preserved history records', async() => {
    const backing = createMemoryBackedStorage();
    const unlimitedSettings = {
      ...copy(SETTINGS_INIT.ugram),
      history: {keepDeletedMessages: true, keepEditHistory: true, retentionDays: 0}
    };
    const ugramManager = createUgramManager(backing, unlimitedSettings);

    await ugramManager.saveRecord({
      id: 'messageDeletion:1001:42',
      type: 'messageDeletion',
      peerId: 1001,
      mid: 42,
      createdAt: Date.now() - 3650 * 86400000
    });

    expect(await ugramManager.pruneExpiredRecords()).toBe(0);
    expect(await ugramManager.getRecord('messageDeletion:1001:42')).toBeTruthy();
  });

  test('mergeUgramPreservedHistory merges deleted messages into timeline and restores storage', async() => {
    const backing = createMemoryBackedStorage();
    const enabledSettings = {
      ...copy(SETTINGS_INIT.ugram),
      history: {keepDeletedMessages: true, keepEditHistory: true, retentionDays: 30}
    };
    const ugramManager = createUgramManager(backing, enabledSettings);

    const deletedMsg = {
      _: 'message',
      id: 104,
      mid: 104,
      peerId: 500,
      date: 1700000104,
      message: 'Deleted in the middle'
    };
    await ugramManager.recordMessageDeletions(500, [{mid: 104, message: deletedMsg}]);

    const reloadedUgram = createUgramManager(backing, enabledSettings);
    const storageMap = new Map([[105, {mid: 105}], [100, {mid: 100}]]);
    const manager = Object.create(AppMessagesManager.prototype);
    manager.appUgramManager = reloadedUgram;
    manager.appPeersManager = {
      isForum: () => false,
      isBotforum: () => false
    };
    manager.getHistoryMessagesStorage = () => storageMap;
    manager.getMessageFromStorage = (storage, mid) => storage.get(mid);
    manager.setMessageToStorage = (storage, message) => storage.set(message.mid, message);

    const merged = await manager.mergeUgramPreservedHistory(
      {peerId: 500, offsetId: 0},
      {count: 2, history: [105, 100], isEnd: {top: false, bottom: true}}
    );

    expect(merged.history).toEqual([105, 104, 100]);
    expect(merged.count).toBe(3);
    expect(storageMap.get(104)).toMatchObject({mid: 104, message: 'Deleted in the middle'});
  });

  test('mergePreservedHistory respects empty chat and bounds', () => {
    const preserved = [
      {mid: 20, message: 'newest deleted'},
      {mid: 10, message: 'older deleted'}
    ];
    const emptyChat = mergePreservedHistory([], preserved, {isTopEnd: true, isBottomEnd: true});
    expect(emptyChat.history).toEqual([20, 10]);

    const midSlice = mergePreservedHistory([15, 5], preserved, {isTopEnd: false, isBottomEnd: false});
    expect(midSlice.history).toEqual([15, 10, 5]);
  });

  test('marks deleted bubbles with is-ugram-deleted class and idempotent deleted badge', async() => {
    const bubble = document.createElement('div');
    const timeSpan = document.createElement('span');
    const timeInner = document.createElement('div');
    timeInner.className = 'time-inner';
    timeSpan.append(timeInner);
    bubble.timeSpan = timeSpan;

    markBubbleUgramDeleted(bubble);
    markBubbleUgramDeleted(bubble);

    expect(bubble.classList.contains('is-ugram-deleted')).toBe(true);
    expect(bubble.classList.contains('has-ugram-deletion')).toBe(true);
    expect(bubble.classList.contains('has-ugram-history')).toBe(true);
    expect(timeSpan.querySelectorAll(':scope > .time-ugram-history')).toHaveLength(1);
    const deletedBadge = timeSpan.querySelector(':scope > .time-ugram-history');
    expect(deletedBadge.classList.contains('time-ugram-history-deleted')).toBe(true);
    expect(deletedBadge.querySelector('.time-ugram-history-icon')).toBeTruthy();
    expect(deletedBadge.dataset.ugramDeleted).toBe('1');
    expect(deletedBadge.title).toContain('Deleted');
    expect(deletedBadge.textContent).not.toContain('deleted');
    expect(timeInner.querySelectorAll(':scope > .time-ugram-history')).toHaveLength(1);

    // Also test async decorateUgramHistoryBadge on restored bubble
    const restoredBubble = document.createElement('div');
    const restoredTimeSpan = document.createElement('span');
    decorateUgramHistoryBadge({
      managers: ((__m) => { mockBackend({history: {...__m.appUgramManager}}); return __m; })({
        appUgramManager: {
          getMessageHistorySummary: async() => ({edits: 0, deletions: 1}),
          getPeerHistorySummaryMap: async() => ({42: {edits: 0, deletions: 1}})
        }
      }),
      bubble: restoredBubble,
      message: {peerId: 1099, mid: 42},
      timeSpan: restoredTimeSpan,
      middleware: () => true
    });
    await new Promise((resolveTimer) => setTimeout(resolveTimer, 0));

    expect(restoredBubble.classList.contains('is-ugram-deleted')).toBe(true);
    expect(restoredBubble.classList.contains('has-ugram-deletion')).toBe(true);
    expect(restoredTimeSpan.querySelector('.time-ugram-history-deleted .time-ugram-history-icon')).toBeTruthy();
  });
});

describe('ugram AyuGram parity — edit history preservation', () => {
  test('persists multiple rapid edits in LocalVault and renders edited badge', async() => {
    const backing = createMemoryBackedStorage();
    const enabledSettings = {
      ...copy(SETTINGS_INIT.ugram),
      history: {keepDeletedMessages: true, keepEditHistory: true, retentionDays: 30}
    };
    const ugramManager = createUgramManager(backing, enabledSettings);

    await ugramManager.recordMessageEdit(
      2002,
      7,
      {_: 'message', mid: 7, peerId: 2002, message: 'v1'},
      {_: 'message', mid: 7, peerId: 2002, message: 'v2'}
    );
    await ugramManager.recordMessageEdit(
      2002,
      7,
      {_: 'message', mid: 7, peerId: 2002, message: 'v2'},
      {_: 'message', mid: 7, peerId: 2002, message: 'v3'}
    );

    const reloaded = createUgramManager(backing, enabledSettings);
    const history = await reloaded.getMessageHistory(2002, 7);
    const summary = await reloaded.getMessageHistorySummary(2002, 7);

    expect(history).toHaveLength(2);
    expect(summary).toEqual({edits: 2, deletions: 0});
    expect(history[0].payload.before.message).toBe('v1');
    expect(history[1].payload.after.message).toBe('v3');

    const bubble = document.createElement('div');
    const timeSpan = document.createElement('span');
    applyUgramHistoryBadge(bubble, timeSpan, summary);
    expect(bubble.classList.contains('has-ugram-history')).toBe(true);
    expect(bubble.classList.contains('is-ugram-deleted')).toBe(false);
    const editedBadge = timeSpan.querySelector('.time-ugram-history');
    expect(editedBadge?.classList.contains('time-ugram-history-edited')).toBe(true);
    expect(editedBadge?.querySelector('.time-ugram-history-icon')).toBeTruthy();
    expect(editedBadge?.dataset.ugramEdits).toBe('2');
    expect(editedBadge?.title).toContain('2 edits');
    expect(editedBadge?.textContent).not.toContain('edited 2');
  });
});

describe('ugram AyuGram parity — Ghost Mode enforcement', () => {
  test('suppresses outbound readHistory when hideReadReceipts is on and allows it when off', async() => {
    const backing = createMemoryBackedStorage();
    const ugramManager = createUgramManager(backing, {
      ...copy(SETTINGS_INIT.ugram),
      ghostMode: {hideReadReceipts: true, hideStories: false, hideTyping: false, hideOnline: false}
    });

    const invokeApi = vi.fn().mockResolvedValue({pts: 1, pts_count: 1});
    const historyStorage = {triedToReadMaxId: 0};
    const manager = Object.create(AppMessagesManager.prototype);
    manager.appUgramManager = ugramManager;
    manager.apiManager = {invokeApi};
    manager.appPeersManager = {
      isChannel: () => false,
      getInputPeerById: (id) => ({_: 'inputPeerUser', user_id: id}),
      getOutputPeer: (id) => ({_: 'peerUser', user_id: id}),
      getPeerString: (id) => String(id)
    };
    manager.apiUpdatesManager = {processLocalUpdate: vi.fn()};
    manager.rootScope = {dispatchEvent: vi.fn()};
    manager.getHistoryStorage = () => historyStorage;
    manager.getMessageByPeer = () => undefined;
    manager.log = vi.fn();

    await manager.readHistory({peerId: 123, maxId: 50, force: true});
    expect(invokeApi).not.toHaveBeenCalled();
    expect(historyStorage.triedToReadMaxId).toBe(0);

    // Turning hideReadReceipts OFF must immediately allow sending the read receipt.
    ugramManager.setSettings({
      ...copy(SETTINGS_INIT.ugram),
      ghostMode: {hideReadReceipts: false, hideStories: false, hideTyping: false, hideOnline: false}
    });
    await manager.readHistory({peerId: 123, maxId: 50, force: true});
    expect(invokeApi).toHaveBeenCalledWith('messages.readHistory', expect.objectContaining({max_id: 50}));
    expect(historyStorage.triedToReadMaxId).toBe(50);
  });

  test('suppresses typing when hideTyping is on and allows when off', async() => {
    const backing = createMemoryBackedStorage();
    const ugramManager = createUgramManager(backing, {
      ...copy(SETTINGS_INIT.ugram),
      ghostMode: {hideReadReceipts: false, hideStories: false, hideTyping: true, hideOnline: false}
    });

    const invokeApi = vi.fn().mockResolvedValue(true);
    const manager = Object.create(AppMessagesManager.prototype);
    manager.appUgramManager = ugramManager;
    manager.apiManager = {invokeApi};
    manager.appPeersManager = {
      peerId: 1,
      isForum: () => false,
      isBotforum: () => false,
      isMonoforum: () => false,
      getInputPeerById: (id) => ({_: 'inputPeerUser', user_id: id})
    };
    manager.canSendToPeer = async() => true;
    manager.typings = {};

    const suppressed = await manager.setTyping(999, {_: 'sendMessageTypingAction'});
    expect(suppressed).toBe(false);
    expect(invokeApi).not.toHaveBeenCalled();

    ugramManager.setSettings({
      ...copy(SETTINGS_INIT.ugram),
      ghostMode: {hideReadReceipts: false, hideStories: false, hideTyping: false, hideOnline: false}
    });
    await manager.setTyping(999, {_: 'sendMessageTypingAction'});
    expect(invokeApi).toHaveBeenCalledWith('messages.setTyping', expect.objectContaining({
      action: {_: 'sendMessageTypingAction'}
    }));
  });

  test('suppresses story views when hideStories is on and allows when off', async() => {
    const backing = createMemoryBackedStorage();
    const ugramManager = createUgramManager(backing, {
      ...copy(SETTINGS_INIT.ugram),
      ghostMode: {hideReadReceipts: false, hideStories: true, hideTyping: false, hideOnline: false}
    });

    const invokeApiSingleProcess = vi.fn().mockResolvedValue(undefined);
    const storiesManager = Object.create(AppStoriesManager.prototype);
    storiesManager.appUgramManager = ugramManager;
    storiesManager.apiManager = {invokeApiSingleProcess};
    storiesManager.apiUpdatesManager = {processLocalUpdate: vi.fn()};
    storiesManager.appPeersManager = {
      getOutputPeer: (id) => ({_: 'peerUser', user_id: id}),
      getInputPeerById: (id) => ({_: 'inputPeerUser', user_id: id})
    };
    storiesManager.getPeerStoriesCache = () => ({maxReadId: 0});

    await storiesManager.readStories(333, 10);
    await storiesManager.incrementStoryViews(333, [10]);
    expect(invokeApiSingleProcess).not.toHaveBeenCalled();

    ugramManager.setSettings({
      ...copy(SETTINGS_INIT.ugram),
      ghostMode: {hideReadReceipts: false, hideStories: false, hideTyping: false, hideOnline: false}
    });
    await storiesManager.readStories(333, 10);
    await storiesManager.incrementStoryViews(333, [10]);
    expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({method: 'stories.readStories'}));
    expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({method: 'stories.incrementStoryViews'}));
  });

  test('forces offline status when hideOnline is on and allows online when off', async() => {
    const backing = createMemoryBackedStorage();
    const ugramManager = createUgramManager(backing, {
      ...copy(SETTINGS_INIT.ugram),
      ghostMode: {hideReadReceipts: false, hideStories: false, hideTyping: false, hideOnline: true}
    });

    const invokeApiSingle = vi.fn().mockResolvedValue(true);
    const usersManager = Object.create(AppUsersManager.prototype);
    usersManager.appUgramManager = ugramManager;
    usersManager.apiManager = {invokeApiSingle};
    usersManager.getSelf = () => ({id: 1});
    usersManager.setUserStatus = vi.fn();

    await usersManager.updateMyOnlineStatus(false);
    expect(invokeApiSingle).toHaveBeenLastCalledWith('account.updateStatus', {offline: true});

    ugramManager.setSettings({
      ...copy(SETTINGS_INIT.ugram),
      ghostMode: {hideReadReceipts: false, hideStories: false, hideTyping: false, hideOnline: false}
    });
    await usersManager.updateMyOnlineStatus(false);
    expect(invokeApiSingle).toHaveBeenLastCalledWith('account.updateStatus', {offline: false});
  });
});

describe('ugram AyuGram parity — shadow-hide filters', () => {
  test('hides matching bubbles and notifications when enabled and unhides when disabled', () => {
    const rule = createShadowHideRule('promo|spam');
    expect(rule).toBeDefined();

    setAppSettingsSilent(copy(SETTINGS_INIT));
    setAppSettingsSilent('ugram', 'filters', 'enabled', true);
    setAppSettingsSilent('ugram', 'filters', 'rules', [rule]);

    const bubble = document.createElement('div');
    const matchingMsg = {_: 'message', message: 'Check this PROMO link'};
    const normalMsg = {_: 'message', message: 'Hello friend'};

    decorateUgramShadowHide(bubble, matchingMsg);
    expect(bubble.classList.contains('is-ugram-shadow-hidden')).toBe(true);
    expect(matchesShadowHide([rule], matchingMsg.message)).toBe(true);

    decorateUgramShadowHide(bubble, normalMsg);
    expect(bubble.classList.contains('is-ugram-shadow-hidden')).toBe(false);
    expect(matchesShadowHide([rule], normalMsg.message)).toBe(false);

    setAppSettingsSilent('ugram', 'filters', 'enabled', false);
    decorateUgramShadowHide(bubble, matchingMsg);
    expect(bubble.classList.contains('is-ugram-shadow-hidden')).toBe(false);
  });
});
