import '@helpers/peerIdPolyfill';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import {createPeersStore} from '@stores/peers';
import {createAdminRecentActionsController} from '@components/vueTabs/adminRecentActionsModel';
import {createChatAutomationController} from '@components/vueTabs/chatAutomationModel';
import {createChatRequestsController} from '@components/vueTabs/chatRequestsModel';
import {createGroupStickersController} from '@components/vueTabs/groupStickersModel';
import {createChatInviteLinkController} from '@components/vueTabs/inviteLinksModel';
import {createPasscodeLockController} from '@components/vueTabs/passcodeLockModel';
import {createPrivacyProfilePhotoController} from '@components/vueTabs/privacyProfilePhotoController';
import {createPrivateSearchController} from '@components/vueTabs/privateSearchModel';
import {createQuickReactionController} from '@components/vueTabs/quickReactionController';
import {createSharedFolderController} from '@components/vueTabs/sharedFolderModel';
import {createStickersAndEmojiController} from '@components/vueTabs/stickersAndEmojiController';
import {createStickersController} from '@components/vueTabs/stickersController';
import {createSettingsOverviewController} from '@/vue/settings/settingsOverviewController';
import {createSettingsOverviewProfileController} from '@/vue/settings/settingsOverviewProfileController';

const wrapStickerMock = vi.fn();
vi.mock('@components/wrappers/sticker', () => ({
  default: (...args) => wrapStickerMock(...args)
}));

import {createStagedStickerSlot} from '@components/vueTabs/stagedStickerRenderer';
import {mockBackend} from '@/tests/helpers/mockBackend';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return {promise, reject, resolve};
}

function createEventSource() {
  const listeners = new Map();
  return {
    addEventListener(name, listener) {
      if(!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(listener);
    },
    removeEventListener(name, listener) {
      listeners.get(name)?.delete(listener);
    },
    emit(name, value) {
      listeners.get(name)?.forEach((listener) => listener(value));
    }
  };
}

afterEach(() => {
  vi.useRealTimers();
  wrapStickerMock.mockReset();
});

describe('vueTabs reactivity and non-flicker fixes', () => {
  it('stages stickers off-DOM and swaps atomically before destroying previous middleware', async() => {
    const first = deferred();
    const second = deferred();
    const destroyed = [];
    wrapStickerMock
      .mockImplementationOnce(({div, middleware}) => {
        middleware.onClean(() => destroyed.push('first'));
        div.textContent = 'sticker-1';
        return {render: first.promise};
      })
      .mockImplementationOnce(({div, middleware}) => {
        middleware.onClean(() => destroyed.push('second'));
        div.textContent = 'sticker-2';
        return {render: second.promise};
      });

    const host = document.createElement('span');
    document.body.append(host);
    const slot = createStagedStickerSlot();

    const p1 = slot.render(host, {id: 1, stickerEmojiRaw: 'a'}, {size: 32, play: false});
    first.resolve();
    await p1;
    expect(host.textContent).toBe('sticker-1');
    expect(destroyed).toEqual([]);

    // Same host + doc id is a no-op
    await slot.render(host, {id: 1, stickerEmojiRaw: 'a'}, {size: 32, play: false});
    expect(wrapStickerMock).toHaveBeenCalledTimes(1);

    // Next doc keeps sticker-1 mounted and middleware alive until second resolves
    const p2 = slot.render(host, {id: 2, stickerEmojiRaw: 'b'}, {size: 32, play: false});
    expect(host.textContent).toBe('sticker-1');
    expect(destroyed).toEqual([]);
    second.resolve();
    await p2;
    expect(host.textContent).toBe('sticker-2');
    expect(destroyed).toEqual(['first']);

    slot.destroy();
    host.remove();
  });

  it('preserves private search results and settledQuery while debouncing a non-empty query', async() => {
    vi.useFakeTimers();
    const messagesManager = {
      getHistory: vi.fn(async({query}) => ({
        count: 1,
        messages: [{_: 'message', id: 1, mid: 1, peerId: 31, fromId: 12, date: 100, message: query, pFlags: {}}]
      }))
    };
    const controller = createPrivateSearchController({messagesManager, peerId: 31, query: '', debounceMs: 50});
    controller.setQuery('alpha', {immediate: true});
    await vi.waitFor(() => expect(controller.getSnapshot().settledQuery).toBe('alpha'));

    controller.setQuery('alpha2');
    expect(controller.getSnapshot().results).toHaveLength(1);
    expect(controller.getSnapshot().count).toBe(1);
    expect(controller.getSnapshot().settledQuery).toBe('alpha');

    controller.setQuery('   ');
    expect(controller.getSnapshot().results).toEqual([]);
    expect(controller.getSnapshot().settledQuery).toBe('');
    controller.dispose();
  });

  it('keeps shared folder rows mounted during filter_update reloads', async() => {
    const secondLoad = deferred();
    let calls = 0;
    const peer = {_: 'channel', id: 101, access_hash: 1, title: 'Chat', photo: {_: 'chatPhotoEmpty'}, date: 1, pFlags: {megagroup: true}, usernames: [{_: 'username', username: 'chat101', pFlags: {active: true}}]};
    const controller = createSharedFolderController({
      payload: {
        filter: {_: 'dialogFilterChatlist', id: 7, title: {_: 'textWithEntities', text: 'Team', entities: []}, includePeerIds: [-101], excludePeerIds: [], pFlags: {}},
        chatlistInvite: {_: 'exportedChatlistInvite', title: 'Team', url: 'https://t.me/+t', peers: [{_: 'peerChannel', channel_id: 101}]}
      },
      managers: ((__m) => { mockBackend({peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, profile: {...__m.appProfileManager}, dialogs: {...__m.filtersStorage}}); return __m; })({
        appPeersManager: {
          getPeer: vi.fn(() => {
            calls++;
            return calls === 1 ? Promise.resolve(peer) : secondLoad.promise;
          })
        },
        appProfileManager: {getCachedFullChat: vi.fn(async() => undefined)},
        filtersStorage: {}
      })
    });

    await controller.load();
    expect(controller.getSnapshot().rows).toHaveLength(1);

    const reload = controller.updateFilter({
      _: 'dialogFilterChatlist',
      id: 7,
      title: {_: 'textWithEntities', text: 'Team 2', entities: []},
      includePeerIds: [-101],
      excludePeerIds: [],
      pFlags: {}
    });
    expect(controller.getSnapshot().isLoading).toBe(false);
    expect(controller.getSnapshot().rows).toHaveLength(1);
    secondLoad.resolve(peer);
    await reload;
    controller.dispose();
  });

  it('keeps passcode ready state during load and ignores unrelated settings changes', async() => {
    const settingsSource = createObservableSnapshot({
      settings: {passcode: {enabled: true, autoLockTimeoutMins: 5, lockShortcutEnabled: true, lockShortcut: ['Ctrl']}, theme: 'day'}
    });
    const pendingState = deferred();
    const controller = createPasscodeLockController({
      managers: ((__m) => { mockBackend({settings: {...__m.appStateManager}}); return __m; })({appStateManager: {getState: vi.fn(() => pendingState.promise)}}),
      settingsAdapter: {
        getSnapshot: () => settingsSource.getSnapshot().settings,
        subscribe(listener) {
          listener(settingsSource.getSnapshot());
          return settingsSource.subscribe(listener);
        }
      }
    });

    const listener = vi.fn();
    controller.subscribe(listener);
    listener.mockClear();

    const loading = controller.load();
    expect(controller.getState().status).toBe('ready');
    settingsSource.setSnapshot({
      settings: {passcode: {enabled: true, autoLockTimeoutMins: 5, lockShortcutEnabled: true, lockShortcut: ['Ctrl']}, theme: 'night'}
    });
    expect(listener).not.toHaveBeenCalled();

    pendingState.resolve({settings: settingsSource.getSnapshot().settings});
    await loading;
    expect(listener).not.toHaveBeenCalled();
    controller.dispose();
  });

  it('preserves invite link importer rows and does not drop overlapping searches', async() => {
    const first = deferred();
    const second = deferred();
    const controller = createChatInviteLinkController({
      payload: {chatId: 77, chatInvite: {_: 'chatInviteExported', link: 'https://t.me/+a', requested: 1, pFlags: {}}},
      managers: ((__m) => { mockBackend({chats: {...__m.appChatInvitesManager, ...__m.appChatsManager}}); return __m; })({
        appChatInvitesManager: {
          getChatInviteImporters: vi.fn()
            .mockResolvedValueOnce({importers: [{_: 'chatInviteImporter', user_id: 1, date: 10}], users: [{_: 'user', id: 1, first_name: 'Ada'}]})
            .mockReturnValueOnce(first.promise)
            .mockReturnValueOnce(second.promise)
        },
        appChatsManager: {}
      })
    });

    await controller.load();
    expect(controller.getSnapshot().rows).toHaveLength(1);

    const p1 = controller.load('b');
    expect(controller.getSnapshot().rows).toHaveLength(1);
    const p2 = controller.load('bo');
    expect(controller.getSnapshot().rows).toHaveLength(1);

    second.resolve({importers: [{_: 'chatInviteImporter', user_id: 2, date: 20}], users: [{_: 'user', id: 2, first_name: 'Bob'}]});
    await p2;
    first.resolve({importers: [{_: 'chatInviteImporter', user_id: 3, date: 30}], users: [{_: 'user', id: 3, first_name: 'Stale'}]});
    await p1;

    expect(controller.getSnapshot().rows.map((row) => row.title)).toEqual(['Bob']);
    controller.dispose();
  });

  it('preserves loaded sticker sets on search and does not wipe status on toggle failure', async() => {
    const pendingSearch = deferred();
    const set = {_: 'stickerSet', id: 1, access_hash: 1, title: 'Cats', short_name: 'cats', count: 2, hash: 1, pFlags: {}};
    const onError = vi.fn();
    const controller = createStickersController({
      manager: {
        getFeaturedStickers: vi.fn(async() => [{_: 'stickerSetCovered', set}]),
        searchStickerSets: vi.fn(() => pendingSearch.promise),
        getStickerSet: vi.fn(async() => ({set, documents: []})),
        toggleStickerSet: vi.fn().mockRejectedValueOnce(new Error('toggle failed'))
      },
      onError
    });

    await controller.load();
    expect(controller.getSnapshot().status).toBe('ready');
    expect(controller.getSnapshot().sets).toHaveLength(1);

    const searching = controller.load('cat');
    expect(controller.getSnapshot().status).toBe('ready');
    expect(controller.getSnapshot().sets).toHaveLength(1);
    pendingSearch.resolve([{_: 'stickerSetCovered', set}]);
    await searching;
    expect(controller.getSnapshot().status).toBe('ready');

    await controller.toggle(set);
    expect(controller.getSnapshot().status).toBe('ready');
    expect(onError).toHaveBeenCalledOnce();
    controller.dispose();
  });

  it('preserves admin recent action logs, join requests, automation bots, and group sticker pack during search/reload', async() => {
    vi.useFakeTimers();

    // Admin recent actions
    const nextAdminLogs = deferred();
    const adminController = createAdminRecentActionsController({
      payload: {channelId: 100, isBroadcast: false},
      managers: ((__m) => { mockBackend({chats: {...__m.appChatsManager}, profile: {...__m.appProfileManager}}); return __m; })({
        appChatsManager: {
          getAdminLogs: vi.fn()
            .mockResolvedValueOnce({items: [{_: 'channelAdminLogEvent', id: 1, date: 1, user_id: 10, action: {_: 'channelAdminLogEventActionToggleInvites', new_value: true}}]})
            .mockReturnValueOnce(nextAdminLogs.promise)
        },
        appProfileManager: {getChannelParticipants: vi.fn(async() => ({count: 0, participants: []}))}
      })
    });
    await adminController.load();
    const applying = adminController.applyFilters();
    expect(adminController.getSnapshot().isReady).toBe(true);
    expect(adminController.getSnapshot().logs).toHaveLength(1);
    nextAdminLogs.resolve({items: []});
    await applying;
    adminController.dispose();

    // Chat requests
    const nextRequests = deferred();
    const requestsController = createChatRequestsController({
      chatId: 77,
      managers: ((__m) => { mockBackend({chats: {...__m.appChatInvitesManager, ...__m.appChatsManager}}); return __m; })({
        appChatInvitesManager: {
          getChatInviteImporters: vi.fn()
            .mockResolvedValueOnce({importers: [{_: 'chatInviteImporter', user_id: 1, date: 10}], users: [{_: 'user', id: 1, first_name: 'Ada'}]})
            .mockReturnValueOnce(nextRequests.promise)
        },
        appChatsManager: {}
      })
    });
    await requestsController.load();
    const reqSearch = requestsController.load('grace');
    expect(requestsController.getSnapshot().rows).toHaveLength(1);
    nextRequests.resolve({importers: [], users: []});
    await reqSearch;
    requestsController.dispose();

    // Chat automation
    const botController = createChatAutomationController({
      managers: ((__m) => { mockBackend({business: {...__m.appBusinessManager}, users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}}); return __m; })({
        appBusinessManager: {searchBusinessBots: vi.fn(async() => ({userIds: [77]})), updateConnectedBot: vi.fn()},
        appUsersManager: {getUser: vi.fn(async() => undefined)}
      }),
      searchDelay: 25
    });
    botController.updateBotQuery('@a');
    await vi.advanceTimersByTimeAsync(25);
    expect(botController.getSnapshot().searchResults).toEqual([77]);
    botController.updateBotQuery('@ab');
    expect(botController.getSnapshot().searchResults).toEqual([77]);
    botController.dispose();

    // Group stickers
    const pack = {_: 'stickerSet', id: 1, access_hash: 1, title: 'Pack', short_name: 'pack', count: 1, hash: 1, pFlags: {}};
    const groupController = createGroupStickersController({
      payload: {chatId: 10, isEmoji: false},
      managers: ((__m) => { mockBackend({chats: {...__m.appChatsManager}, profile: {...__m.appProfileManager}, stickers: {...__m.appStickersManager}}); return __m; })({
        appChatsManager: {getChat: vi.fn(async() => ({_: 'channel', id: 10, pFlags: {megagroup: true}}))},
        appProfileManager: {getChatFull: vi.fn(async() => ({_: 'channelFull', id: 10, stickerset: pack}))},
        appStickersManager: {
          getAllStickers: vi.fn(async() => ({_: 'messages.allStickers', sets: [pack]})),
          getStickerSet: vi.fn(async() => ({set: pack}))
        },
        getAppConfig: vi.fn(async() => ({}))
      })
    });
    await groupController.load();
    groupController.setQuery('pack');
    await vi.advanceTimersByTimeAsync(300);
    expect(groupController.getSnapshot().foundSet).toBe(pack);
    groupController.setQuery('pack2');
    expect(groupController.getSnapshot().foundSet).toBe(pack);
    groupController.dispose();
  });

  it('preserves settings overview recipients, uses loadingMore for wallet pagination, and filters profile updates', async() => {
    const pendingSearch = deferred();
    const pendingPage = deferred();
    const peerId = {toString: () => '17', toUserId: () => 17};
    const overview = createSettingsOverviewController({
      managers: ((__m) => { mockBackend({payments: {...__m.appGiftsManager, ...__m.appPaymentsManager, ...(__m.appPaymentsManager?.getInputInvoiceByPeerId ? {resolveInvoiceByPeer: __m.appPaymentsManager.getInputInvoiceByPeerId} : {}), ...(__m.appPaymentsManager?.getInputInvoiceBySlug ? {resolveInvoiceBySlug: __m.appPaymentsManager.getInputInvoiceBySlug} : {})}, messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, profile: {...__m.appProfileManager}, users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}}); return __m; })({
        appGiftsManager: {},
        appMessagesManager: {getTopMessages: vi.fn(async() => ({dialogs: []}))},
        appPaymentsManager: {
          getStarsStatus: vi.fn(async() => ({balance: {amount: 10, nanos: 0}})),
          getStarsTransactions: vi.fn()
            .mockResolvedValueOnce({history: [{id: '1', date: 1, stars: {amount: 5, nanos: 0}}], next_offset: 'next'})
            .mockReturnValueOnce(pendingPage.promise)
        },
        appPeersManager: {
          isRegularUser: vi.fn(async() => true),
          isBroadcast: vi.fn(async() => false),
          getPeer: vi.fn(async() => ({first_name: 'Casey'}))
        },
        appProfileManager: {},
        appUsersManager: {
          getContactsPeerIds: vi.fn()
            .mockResolvedValueOnce([peerId])
            .mockReturnValueOnce(pendingSearch.promise),
          searchContacts: vi.fn(async() => ({my_results: [], results: []}))
        }
      })
    });

    await overview.openGiftRecipients();
    expect(overview.getSnapshot().recipients).toHaveLength(1);
    const searching = overview.searchRecipients('c');
    expect(overview.getSnapshot().recipients).toHaveLength(1);
    pendingSearch.resolve([peerId]);
    await searching;

    await overview.openWallet(false);
    const loadingMore = overview.loadMoreHistory();
    expect(overview.getSnapshot().loading).toBe(false);
    expect(overview.getSnapshot().loadingMore).toBe(true);
    pendingPage.resolve({history: [], next_offset: ''});
    await loadingMore;
    overview.dispose();

    // Settings overview profile controller filtering
    const peers = createPeersStore();
    peers.reconcilePeer(17, {_: 'user', id: 17, first_name: 'Me', pFlags: {}});
    const fullSource = createObservableSnapshot({about: 'Bio'});
    const fullAccessor = () => fullSource.getSnapshot();
    fullAccessor.subscribe = (fn) => fullSource.subscribe(fn);
    const settingsSource = createObservableSnapshot({qrCode: {selectedThemeId: 'night'}, theme: 'day'});
    const profile = createSettingsOverviewProfileController({
      peerId: 17,
      peers,
      fullPeers: {getAccessor: () => fullAccessor, request: vi.fn(() => deferred().promise)},
      appSettings: {getSnapshot: settingsSource.getSnapshot, subscribe: settingsSource.subscribe}
    });
    const listener = vi.fn();
    profile.subscribe(listener);

    // Unrelated peer update & unrelated setting update must not publish
    peers.reconcilePeer(999, {_: 'user', id: 999, first_name: 'Other', pFlags: {}});
    settingsSource.setSnapshot({qrCode: {selectedThemeId: 'night'}, theme: 'night'});
    expect(listener).not.toHaveBeenCalled();

    // Background refresh with cached fullPeer must not set loading: true
    void profile.refresh(true);
    expect(profile.getSnapshot().loading).toBe(false);
    profile.dispose();
  });

  it('keeps privacy photo, stickers/emoji, and quick reaction controllers flicker-free on reloads/events', async() => {
    const events = createEventSource();

    // Privacy profile photo
    const photoReload = deferred();
    const photoController = createPrivacyProfilePhotoController({
      eventSource: events,
      myUserId: 7,
      profileManager: {
        getProfile: vi.fn()
          .mockResolvedValueOnce({fallback_photo: {_: 'photo', id: 1}})
          .mockReturnValueOnce(photoReload.promise)
      }
    });
    await photoController.refresh();
    events.emit('user_full_update', 7);
    expect(photoController.getSnapshot().isLoading).toBe(false);
    photoReload.resolve({fallback_photo: {_: 'photo', id: 2}});
    photoController.dispose();

    // Stickers and emoji
    const set = {_: 'stickerSet', id: 10, title: 'Pack', count: 1};
    const stickersReload = deferred();
    const emojiController = createStickersAndEmojiController({
      eventSource: events,
      stickersManager: {
        getAllStickers: vi.fn()
          .mockResolvedValueOnce({_: 'messages.allStickers', sets: [set]})
          .mockReturnValueOnce(stickersReload.promise)
      },
      reactionsManager: {getQuickReaction: vi.fn(async() => ({_: 'availableReaction', static_icon: {id: 1}}))},
      emojiManager: {}
    });
    await emojiController.load();
    const emojiListener = vi.fn();
    emojiController.subscribe(emojiListener);

    // No-op delete & top do not emit
    events.emit('stickers_deleted', {id: 999});
    events.emit('stickers_top', 10);
    expect(emojiListener).not.toHaveBeenCalled();

    // Reload preserves existing sets and status: 'ready'
    const reloading = emojiController.load();
    expect(emojiController.getSnapshot().status).toBe('ready');
    expect(emojiController.getSnapshot().stickerSets).toEqual([set]);
    stickersReload.resolve({_: 'messages.allStickers', sets: [set]});
    await reloading;
    emojiController.dispose();

    // Quick reaction
    const qrReload = deferred();
    const qrController = createQuickReactionController({
      eventSource: events,
      manager: {
        getQuickReaction: vi.fn()
          .mockResolvedValueOnce({_: 'availableReaction', reaction: '❤️'})
          .mockReturnValueOnce(qrReload.promise),
        getAvailableReactions: vi.fn(async() => [{_: 'availableReaction', reaction: '❤️', pFlags: {}}])
      }
    });
    await qrController.load();
    const qrListener = vi.fn();
    qrController.subscribe(qrListener);
    events.emit('quick_reaction', {_: 'availableReaction', reaction: '❤️'});
    expect(qrListener).not.toHaveBeenCalled();
    const qrLoading = qrController.load();
    expect(qrController.getSnapshot().isLoading).toBe(false);
    qrReload.resolve({_: 'availableReaction', reaction: '❤️'});
    await qrLoading;
    qrController.dispose();
  });
});
