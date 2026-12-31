import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';

const mocks = vi.hoisted(() => {
  if(typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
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
  const listeners = new Map();
  const rootScope = {
    myId: 1,
    premium: false,
    getPremium: () => false,
    dispatchEvent: vi.fn(),
    dispatchEventSingle: vi.fn(),
    addEventListener: vi.fn((name, listener) => {
      const set = listeners.get(name) || new Set();
      set.add(listener);
      listeners.set(name, set);
    }),
    removeEventListener: vi.fn((name, listener) => {
      listeners.get(name)?.delete(listener);
    }),
    emit(name, payload) {
      listeners.get(name)?.forEach((listener) => listener(payload));
    },
    managers: {
      appPrivacyManager: {
        getContentSettings: vi.fn(async() => ({pFlags: {}}))
      },
      appStoriesManager: {
        getPeersStoriesSegments: vi.fn(async() => [])
      },
      dialogsStorage: {
        getDialogs: vi.fn(async() => ({dialogs: []})),
        getFolderUnreadCount: vi.fn(async() => ({unreadCount: 0}))
      },
      rootScope: {
        getPremium: vi.fn(async() => false)
      }
    }
  };
  return {
    avatarNew: vi.fn((opts) => {
      const node = document.createElement('div');
      node.dataset.peerId = String(opts.peerId);
      node.dataset.noFadeIn = String(!!opts.noFadeIn);
      return {
        node,
        readyThumbPromise: Promise.resolve()
      };
    }),
    listeners,
    renderRecentForumTopics: vi.fn(),
    rootScope,
    fullPeers: new Map(),
    chats: new Map(),
    chatInstances: []
  };
});

vi.mock('@backend', () => ({
  default: {
    privacy: mocks.rootScope.managers.appPrivacyManager,
    stories: mocks.rootScope.managers.appStoriesManager,
    dialogs: mocks.rootScope.managers.dialogsStorage,
    session: mocks.rootScope.managers.rootScope,
    calls: {
      getGroupCallPreview: vi.fn(async() => ({call: {id: '1', participants_count: 1}, participants: []}))
    },
    messages: {
      isDialogUnread: vi.fn(async() => false)
    }
  }
}));
vi.mock('@lib/rootScope', () => ({default: mocks.rootScope}));
vi.mock('@components/avatarNew', () => ({avatarNew: mocks.avatarNew}));
vi.mock('@components/wrappers/recentForumTopics', () => ({
  getRecentForumTopicsOwner: vi.fn(),
  projectRecentForumTopics: vi.fn(),
  renderRecentForumTopics: mocks.renderRecentForumTopics
}));
vi.mock('@stores/fullPeers', () => ({
  getFullPeerAccessor: (peerId) => ({
    getSnapshot: () => mocks.fullPeers.get(peerId),
    subscribe: () => () => {}
  })
}));
vi.mock('@stores/peers', async(importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getChatAccessor: (chatId) => ({
      getSnapshot: () => mocks.chats.get(chatId),
      subscribe: () => () => {}
    })
  };
});
vi.mock('@lib/calls/groupCallsController', () => ({
  default: {
    groupCall: undefined,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  }
}));
vi.mock('@components/chat/chat', () => ({
  default: class FakeChat {
    constructor() {
      this.container = document.createElement('div');
      const control = document.createElement('div');
      control.className = 'chat-input-control';
      const center = document.createElement('div');
      center.className = 'chat-input-plate-center';
      control.append(center);
      this.container.append(control);
      mocks.chatInstances.push(this);
    }
    setType() {}
    recomputePaddings() {}
    setPeer() {}
    beforeDestroy() {}
    destroy() {}
  }
}));
vi.mock('@components/popups/chatPreviewBackground', () => ({
  default: vi.fn(() => vi.fn())
}));
vi.mock('@lib/appImManager', () => ({default: {}}));
vi.mock('@lib/langPack', () => {
  const i18n = vi.fn((key) => {
    const span = document.createElement('span');
    span.textContent = key;
    return span;
  });
  const I18n = {
    format: (key) => key,
    getIsRTL: () => false,
    getSnapshot: () => ({isRTL: false}),
    i18n,
    subscribe: () => () => {}
  };
  return {
    default: I18n,
    I18n,
    i18n
  };
});

import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE} from '@appManagers/constants';
import {getMiddleware} from '@helpers/middleware';
import StackedAvatars from '@components/stackedAvatars';
import {dialogRenderingMethods} from '@lib/appDialogsManager/dialogRendering';
import {createArchiveDialogState} from '@components/archiveDialog';
import {AutonomousDialogList} from '@components/autonomousDialogList/dialogs';
import {createChatGroupCallPlateController} from '@components/chat/topbarGroupCall/controller';
import {createChatPreviewSession} from '@components/popups/chatPreviewSession';
import {matchesProfilePeerEvent} from '@components/profile/peerProfileController';
import {reconcileCommunityDialog} from '@stores/communities';
import {reconcilePeer} from '@stores/peers';
import {i18n} from '@lib/langPack';
import {mockBackend} from '@/tests/helpers/mockBackend';

const deferred = () => {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return {promise, resolve};
};

const flush = async() => {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
};

describe('flicker, clear-before-await, and listener filtering fixes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listeners.clear();
    mocks.fullPeers.clear();
    mocks.chats.clear();
    mocks.chatInstances.length = 0;
  });

  afterEach(() => {
    document.body.replaceChildren();
  });

  it('StackedAvatars reuses unchanged slot nodes and uses noFadeIn for newly added update slots', async() => {
    const mw = getMiddleware();
    const stacked = new StackedAvatars({avatarSize: 28, middleware: mw.get()});
    await stacked.render([10, 20, 30]);
    const initialNodes = Array.from(stacked.container.children);
    expect(initialNodes).toHaveLength(3);
    expect(mocks.avatarNew).toHaveBeenCalledTimes(3);

    // Re-rendering identical peerIds reuses all 3 slot containers without calling avatarNew
    await stacked.render([10, 20, 30]);
    expect(Array.from(stacked.container.children)).toEqual(initialNodes);
    expect(mocks.avatarNew).toHaveBeenCalledTimes(3);

    // Updating [10, 20, 30] -> [20, 30, 40] keeps 20 & 30 containers and adds 40 with noFadeIn: true
    await stacked.render([20, 30, 40]);
    const updatedNodes = Array.from(stacked.container.children);
    expect(updatedNodes).toHaveLength(3);
    expect(mocks.avatarNew).toHaveBeenCalledTimes(4);
    expect(updatedNodes[0].dataset.peerId || updatedNodes[0].firstChild.dataset.peerId).toBe('40');
    expect(updatedNodes[0].firstChild.dataset.noFadeIn).toBe('true');
    expect(updatedNodes[1]).toBe(initialNodes[0]); // peer 30 reused
    expect(updatedNodes[2]).toBe(initialNodes[1]); // peer 20 reused
    mw.destroy();
  });

  it('dialogRendering.setRecentForumTopics swaps atomically after await without premature removal', async() => {
    const mw = getMiddleware();
    const container = document.createElement('div');
    const subtitleEl = document.createElement('div');
    container.append(subtitleEl);
    const listEl = document.createElement('a');
    const syncBadgeHost = vi.fn();
    const dialogElement = {
      container,
      dom: {listEl, subtitleEl},
      middlewareHelper: mw,
      syncBadgeHost
    };

    const firstLine = document.createDocumentFragment();
    firstLine.append('Topic A');
    mocks.renderRecentForumTopics.mockResolvedValueOnce(firstLine);

    await dialogRenderingMethods.setRecentForumTopics(
      dialogElement,
      {key: 'k1', topics: [{id: 1}]},
      mw.get(),
      () => true
    );
    const firstSpan = dialogElement.dom.recentTopicsSpan;
    const firstHelper = dialogElement.dom.recentTopicsMiddlewareHelper;
    expect(firstSpan?.textContent).toBe('Topic A');
    expect(listEl.classList.contains('with-midtitle')).toBe(true);
    const firstDestroySpy = vi.spyOn(firstHelper, 'destroy');

    // Second render awaits: old span, class, and middleware must remain intact until resolved
    const pending = deferred();
    mocks.renderRecentForumTopics.mockReturnValueOnce(pending.promise);
    const secondPromise = dialogRenderingMethods.setRecentForumTopics(
      dialogElement,
      {key: 'k2', topics: [{id: 2}]},
      mw.get(),
      () => true
    );

    expect(dialogElement.dom.recentTopicsSpan).toBe(firstSpan);
    expect(firstSpan.parentNode).toBe(container);
    expect(listEl.classList.contains('with-midtitle')).toBe(true);
    expect(firstDestroySpy).not.toHaveBeenCalled();

    const secondLine = document.createDocumentFragment();
    secondLine.append('Topic B');
    pending.resolve(secondLine);
    await secondPromise;

    expect(dialogElement.dom.recentTopicsSpan?.textContent).toBe('Topic B');
    expect(dialogElement.dom.recentTopicsSpan).not.toBe(firstSpan);
    expect(firstSpan.parentNode).toBeNull();
    expect(firstDestroySpy).toHaveBeenCalledOnce();
    expect(listEl.classList.contains('with-midtitle')).toBe(true);

    // Clearing topics removes midtitle and class
    await dialogRenderingMethods.setRecentForumTopics(
      dialogElement,
      undefined,
      mw.get(),
      () => true
    );
    expect(dialogElement.dom.recentTopicsSpan).toBeUndefined();
    expect(listEl.classList.contains('with-midtitle')).toBe(false);
    mw.destroy();
  });

  it('archiveDialog filters story events and unrelated/unchanged peer updates', async() => {
    const archivedPeerId = 101;
    const unrelatedPeerId = 202;
    reconcilePeer(archivedPeerId, {_: 'user', id: archivedPeerId, first_name: 'Alice', pFlags: {}});
    reconcilePeer(unrelatedPeerId, {_: 'user', id: unrelatedPeerId, first_name: 'Bob', pFlags: {}});

    mocks.rootScope.managers.dialogsStorage.getDialogs.mockResolvedValueOnce({
      dialogs: [{_: 'dialog', peerId: archivedPeerId, folder_id: FOLDER_ID_ARCHIVE, unread_count: 1, index_1: 100}]
    });
    const archive = createArchiveDialogState({onHasArchiveDialogChanged: vi.fn()});
    await archive.state.ensureHydrated();

    const subscriber = vi.fn();
    archive.state.subscribe(subscriber);
    subscriber.mockClear();
    mocks.rootScope.managers.appStoriesManager.getPeersStoriesSegments.mockClear();

    // Unrelated story events do not fetch stories
    mocks.rootScope.emit('story_new', {peerId: unrelatedPeerId});
    mocks.rootScope.emit('peer_stories', {peerId: unrelatedPeerId});
    await flush();
    expect(mocks.rootScope.managers.appStoriesManager.getPeersStoriesSegments).not.toHaveBeenCalled();

    // Archived peer story event DOES fetch stories
    mocks.rootScope.emit('story_new', {peerId: archivedPeerId});
    await flush();
    expect(mocks.rootScope.managers.appStoriesManager.getPeersStoriesSegments).toHaveBeenCalledTimes(1);

    // Unrelated peer change does not emit
    reconcilePeer(unrelatedPeerId, {_: 'user', id: unrelatedPeerId, first_name: 'Bob Renamed', pFlags: {}});
    expect(subscriber).not.toHaveBeenCalled();

    // Status-only change on archived peer (same projected title/unread) does not emit
    reconcilePeer(archivedPeerId, {_: 'user', id: archivedPeerId, first_name: 'Alice', status: {_: 'userStatusOnline'}, pFlags: {}});
    expect(subscriber).not.toHaveBeenCalled();

    // Title change on archived peer DOES emit
    reconcilePeer(archivedPeerId, {_: 'user', id: archivedPeerId, first_name: 'Alicia', status: {_: 'userStatusOnline'}, pFlags: {}});
    expect(subscriber).toHaveBeenCalledTimes(1);

    archive.dispose();
  });

  it('topbarGroupCall controller filters group_call_participant by active groupCallId', async() => {
    const peerId = (-500).toPeerId(true);
    mocks.chats.set(500, {_: 'channel', id: 500, pFlags: {call_active: true, call_not_empty: true}});
    mocks.fullPeers.set(peerId, {_: 'channelFull', call: {id: 'call-active'}});

    const getGroupCallPreview = vi.fn(async() => ({
      call: {_: 'groupCall', id: 'call-active', participants_count: 3, pFlags: {}, title: 'Standup'},
      peerIds: [1, 2]
    }));
    const controller = createChatGroupCallPlateController({
      eventSource: mocks.rootScope,
      managers: ((__m) => { mockBackend({calls: {...__m.appGroupCallsManager, ...(__m.appGroupCallsManager?.saveApiParticipant ? {saveParticipant: __m.appGroupCallsManager.saveApiParticipant} : {})}}); return __m; })({appGroupCallsManager: {getGroupCallPreview}})
    });

    controller.setPeerId(peerId);
    await flush();
    expect(getGroupCallPreview).toHaveBeenCalledTimes(1);
    getGroupCallPreview.mockClear();

    // Unrelated groupCallId must be ignored
    mocks.rootScope.emit('group_call_participant', {groupCallId: 'call-other', participant: {}});
    await flush();
    expect(getGroupCallPreview).not.toHaveBeenCalled();

    // Matching groupCallId refreshes
    mocks.rootScope.emit('group_call_participant', {groupCallId: 'call-active', participant: {}});
    await flush();
    expect(getGroupCallPreview).toHaveBeenCalledTimes(1);

    controller.dispose();
  });

  it('chatPreviewSession filters dialogs_multiupdate by peerId and skips redundant setLabel calls', async() => {
    const peerId = 77;
    const otherPeerId = 88;
    let isUnread = true;
    const getAnyDialog = vi.fn(async() => ({_: 'dialog', peerId}));
    const isDialogUnread = vi.fn(async() => isUnread);
    const mw = getMiddleware();
    const host = document.createElement('div');
    const bgHost = document.createElement('div');
    const container = document.createElement('div');
    document.body.append(host, bgHost, container);

    const session = createChatPreviewSession({
      backgroundHost: bgHost,
      chatHost: host,
      controller: {
        container,
        hide: vi.fn(),
        managers: ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}, dialogs: {...__m.dialogsStorage}}); return __m; })({
          appMessagesManager: {isDialogUnread},
          dialogsStorage: {getAnyDialog}
        }),
        middleware: mw.get()
      },
      options: {peerId}
    });
    await flush();

    // Initial setLabel('MarkAsRead') + refresh sees unread=true -> key unchanged so i18n only called once!
    expect(i18n).toHaveBeenCalledTimes(1);
    expect(i18n).toHaveBeenCalledWith('MarkAsRead');
    getAnyDialog.mockClear();

    // Unrelated dialogs_multiupdate must not refresh
    mocks.rootScope.emit('dialogs_multiupdate', new Map([[otherPeerId, {dialog: {peerId: otherPeerId}}]]));
    await flush();
    expect(getAnyDialog).not.toHaveBeenCalled();

    // Matching dialogs_multiupdate refreshes and updates label only when unread flips
    isUnread = false;
    mocks.rootScope.emit('dialogs_multiupdate', new Map([[peerId, {dialog: {peerId}}]]));
    await flush();
    expect(getAnyDialog).toHaveBeenCalledTimes(1);
    expect(i18n).toHaveBeenCalledTimes(2);
    expect(i18n).toHaveBeenLastCalledWith('MarkAsUnread');

    session.destroy();
    mw.destroy();
  });

  it('matchesProfilePeerEvent accurately filters user/chat events for production profile controllers', () => {
    const userPeerId = (42).toPeerId(false);
    const chatPeerId = (555).toPeerId(true);

    expect(matchesProfilePeerEvent('user_update', 42, {peerId: userPeerId})).toBe(true);
    expect(matchesProfilePeerEvent('user_update', 99, {peerId: userPeerId})).toBe(false);
    expect(matchesProfilePeerEvent('contacts_update', 42, {peerId: userPeerId})).toBe(true);
    expect(matchesProfilePeerEvent('contacts_update', 99, {peerId: userPeerId})).toBe(false);
    expect(matchesProfilePeerEvent('peer_full_update', 42, {peerId: userPeerId})).toBe(true);
    expect(matchesProfilePeerEvent('peer_full_update', -42, {peerId: userPeerId})).toBe(false);

    expect(matchesProfilePeerEvent('chat_update', 555, {peerId: chatPeerId})).toBe(true);
    expect(matchesProfilePeerEvent('chat_update', 556, {peerId: chatPeerId})).toBe(false);
    expect(matchesProfilePeerEvent('user_update', 555, {peerId: chatPeerId})).toBe(false);
    expect(matchesProfilePeerEvent('dialog_notify_settings', {peerId: chatPeerId}, {peerId: chatPeerId})).toBe(true);
    expect(matchesProfilePeerEvent('dialog_notify_settings', {peerId: userPeerId}, {peerId: chatPeerId})).toBe(false);
  });

  it('AutonomousDialogList.setupCommunityProjection ignores unrelated peer updates and unchanged projections', () => {
    const communityId = 700;
    const communityPeerId = communityId.toPeerId(true);
    const linkedPeerId = (-701).toPeerId(true);
    const unrelatedPeerId = 909;

    reconcilePeer(communityPeerId, {
      _: 'community',
      id: communityId,
      title: 'Collapsed Community',
      pFlags: {collapsed_in_dialogs: true}
    });
    reconcilePeer(linkedPeerId, {
      _: 'channel',
      id: 701,
      linked_community_id: communityId,
      pFlags: {}
    });
    reconcilePeer(unrelatedPeerId, {
      _: 'user',
      id: unrelatedPeerId,
      first_name: 'Unrelated',
      pFlags: {}
    });
    reconcileCommunityDialog(communityId, {
      communityId,
      dialogs: [{_: 'dialog', peerId: linkedPeerId, folder_id: FOLDER_ID_ALL}],
      pFlags: {},
      pinnedOrderIndex: -1,
      pinnedOrderLength: 0,
      sortDate: 1000
    });

    const instance = Object.create(AutonomousDialogList.prototype);
    instance.indexKey = 'index_0';
    instance.communityProjectionRows = new Map();
    instance.communityProjectionSnapshot = [];
    instance.projectedPeerIds = new Set();
    instance.projectedPeerFolderIds = new Map();
    instance.scheduleCommunityProjection = vi.fn(async() => undefined);

    instance.setupCommunityProjection();
    expect(instance.scheduleCommunityProjection).toHaveBeenCalledTimes(1);
    instance.scheduleCommunityProjection.mockClear();

    // Unrelated user update must NOT trigger scheduleCommunityProjection
    reconcilePeer(unrelatedPeerId, {
      _: 'user',
      id: unrelatedPeerId,
      first_name: 'Unrelated Online',
      status: {_: 'userStatusOnline'},
      pFlags: {}
    });
    expect(instance.scheduleCommunityProjection).not.toHaveBeenCalled();

    // Linked peer update that does not alter projection map must NOT trigger scheduleCommunityProjection
    reconcilePeer(linkedPeerId, {
      _: 'channel',
      id: 701,
      linked_community_id: communityId,
      title: 'Renamed Channel',
      pFlags: {}
    });
    expect(instance.scheduleCommunityProjection).not.toHaveBeenCalled();

    // Uncollapsing the community DOES change the projection map and triggers scheduleCommunityProjection
    reconcilePeer(communityPeerId, {
      _: 'community',
      id: communityId,
      title: 'Collapsed Community',
      pFlags: {collapsed_in_dialogs: false}
    });
    expect(instance.scheduleCommunityProjection).toHaveBeenCalledTimes(1);

    instance.communityProjectionDispose?.();
    reconcileCommunityDialog(communityId, undefined);
  });
});
