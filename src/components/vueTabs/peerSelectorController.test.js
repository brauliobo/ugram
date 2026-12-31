import '@helpers/peerIdPolyfill';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {createPeerSelectorController} from '@components/vueTabs/peerSelectorController';
import {mockBackend} from '@/tests/helpers/mockBackend';

function managers(overrides = {}) {
  return ((__m) => { mockBackend({peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, profile: {...__m.appProfileManager}, users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}, dialogs: {...__m.dialogsStorage}}); return __m; })({
    appPeersManager: {
      isAnyGroup: vi.fn().mockResolvedValue(true),
      isUser: vi.fn().mockResolvedValue(true)
    },
    appProfileManager: {
      getParticipants: vi.fn().mockResolvedValue({count: 0, participants: []})
    },
    appUsersManager: {
      getContactsPeerIds: vi.fn().mockResolvedValue([]),
      searchContacts: vi.fn().mockResolvedValue({my_results: [], results: []})
    },
    dialogsStorage: {
      getDialogs: vi.fn().mockResolvedValue({dialogs: [], isEnd: true})
    },
    ...overrides
  });
}

describe('peer selector controller', () => {
  afterEach(() => vi.useRealTimers());

  it('paginates contacts deterministically and enforces peer-only limits', async() => {
    const peerIds = Array.from({length: 55}, (_, index) => index + 1);
    const source = managers();
    source.appUsersManager.getContactsPeerIds.mockResolvedValue(peerIds);
    const onLimitReached = vi.fn();
    const controller = createPeerSelectorController({
      initialSelected: ['contacts'],
      limit: 1,
      managers: source,
      onLimitReached,
      peerTypes: ['contacts']
    });
    await controller.loadMore();
    expect(controller.getSnapshot().rows).toHaveLength(50);
    expect(controller.getSnapshot().isEnd).toBe(false);
    await controller.loadMore();
    expect(controller.getSnapshot().rows).toHaveLength(55);
    expect(controller.toggle(1)).toBe(true);
    expect(controller.toggle(2)).toBe(false);
    expect(onLimitReached).toHaveBeenCalledOnce();
  });

  it('debounces search for 200ms and ignores stale results', async() => {
    vi.useFakeTimers();
    let resolveOld;
    const source = managers();
    source.appUsersManager.getContactsPeerIds.mockImplementation((query) => {
      if(query === 'old') return new Promise((resolve) => resolveOld = resolve);
      return Promise.resolve([2]);
    });
    const controller = createPeerSelectorController({managers: source, peerTypes: ['contacts']});
    controller.setQuery('old');
    await vi.advanceTimersByTimeAsync(200);
    controller.setQuery('new');
    await vi.advanceTimersByTimeAsync(200);
    resolveOld([1]);
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.getSnapshot().query).toBe('new');
    expect(controller.getSnapshot().rows.map(({peerId}) => peerId)).toEqual([2]);
  });

  it('keeps contacts without dialogs when dialog fallback suppresses global search results', async() => {
    const source = managers();
    source.appUsersManager.getContactsPeerIds.mockResolvedValue([1]);
    source.appUsersManager.searchContacts.mockResolvedValue({my_results: [2], results: [3]});
    const controller = createPeerSelectorController({
      contactsDialogFallback: true,
      managers: source,
      peerTypes: ['contacts']
    });
    controller.setQuery('contact');
    await controller.refresh();
    expect(source.appUsersManager.getContactsPeerIds).toHaveBeenCalledWith('contact');
    expect(controller.getSnapshot().rows.map(({peerId}) => peerId)).toEqual([1, 2]);
  });

  it('loads dialog and participant pages through owning managers', async() => {
    const source = managers();
    source.dialogsStorage.getDialogs
      .mockResolvedValueOnce({dialogs: [{index: 10, peerId: -4}], isEnd: true})
      .mockResolvedValueOnce({dialogs: [{index: 9, peerId: -5}], isEnd: true});
    source.appProfileManager.getParticipants.mockResolvedValue({
      count: 1,
      participants: [{_: 'channelParticipantAdmin', user_id: 7}]
    });
    const dialogs = createPeerSelectorController({managers: source, peerTypes: ['dialogs']});
    await dialogs.loadMore();
    expect(dialogs.getSnapshot().rows.map(({peerId}) => peerId)).toEqual([-4]);
    await dialogs.loadMore();
    expect(dialogs.getSnapshot().rows.map(({peerId}) => peerId)).toEqual([-4, -5]);
    expect(source.dialogsStorage.getDialogs).toHaveBeenLastCalledWith(expect.objectContaining({filterId: 1}));
    const participants = createPeerSelectorController({
      channelPeerId: (-42).toPeerId(),
      managers: source,
      peerTypes: ['channelParticipants']
    });
    await participants.loadMore();
    expect(participants.getSnapshot().rows[0]).toMatchObject({peerId: 7});
    expect(source.appProfileManager.getParticipants).toHaveBeenCalledWith(expect.objectContaining({
      filter: {_: 'channelParticipantsRecent'},
      limit: 50,
      offset: 0
    }));
  });

  it('loads channel contacts first in a dedicated section, deduplicates them from subscribers, and uses search filter on query', async() => {
    const source = managers();
    source.appProfileManager.getParticipants
      .mockResolvedValueOnce({
        count: 2,
        participants: [
          {_: 'channelParticipant', user_id: 101, date: 1789229947},
          {_: 'channelParticipantAdmin', user_id: 102, date: 1786318534}
        ]
      })
      .mockResolvedValueOnce({
        count: 3,
        participants: [
          {_: 'channelParticipant', user_id: 101, date: 1789229947},
          {_: 'channelParticipant', user_id: 201, date: 1798407504}
        ]
      });
    const selector = createPeerSelectorController({
      channelPeerId: (-42).toPeerId(),
      managers: source,
      peerTypes: ['channelParticipantsContacts', 'channelParticipants']
    });
    await selector.loadMore();

    expect(selector.getSnapshot().rows).toEqual([
      {participant: {_: 'channelParticipant', user_id: 101, date: 1789229947}, peerId: 101, section: 'contacts'},
      {participant: {_: 'channelParticipantAdmin', user_id: 102, date: 1786318534}, peerId: 102, section: 'contacts'},
      {participant: {_: 'channelParticipant', user_id: 201, date: 1798407504}, peerId: 201, section: 'members'}
    ]);
    expect(source.appProfileManager.getParticipants).toHaveBeenNthCalledWith(1, expect.objectContaining({
      filter: {_: 'channelParticipantsContacts', q: ''}
    }));
    expect(source.appProfileManager.getParticipants).toHaveBeenNthCalledWith(2, expect.objectContaining({
      filter: {_: 'channelParticipantsRecent'}
    }));
  });

  it('refreshes silently with preserveRows without clearing rows or flashing loading', async() => {
    let resolveRefresh;
    const source = managers();
    source.appProfileManager.getParticipants
      .mockResolvedValueOnce({
        count: 1,
        participants: [{_: 'channelParticipant', user_id: 101}]
      })
      .mockImplementationOnce(() => new Promise((resolve) => resolveRefresh = resolve));

    const selector = createPeerSelectorController({
      channelPeerId: (-42).toPeerId(),
      managers: source,
      peerTypes: ['channelParticipants']
    });
    await selector.loadMore();
    expect(selector.getSnapshot().rows.map(({peerId}) => peerId)).toEqual([101]);

    const snapshots = [];
    selector.subscribe((next) => snapshots.push(next));
    snapshots.length = 0;

    const pending = selector.refresh({preserveRows: true});
    expect(snapshots).toEqual([]);
    expect(selector.getSnapshot().loading).toBe(false);
    expect(selector.getSnapshot().rows.map(({peerId}) => peerId)).toEqual([101]);

    resolveRefresh({
      count: 2,
      participants: [
        {_: 'channelParticipant', user_id: 101},
        {_: 'channelParticipant', user_id: 202}
      ]
    });
    await pending;

    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].loading).toBe(false);
    expect(snapshots[0].rows.map(({peerId}) => peerId)).toEqual([101, 202]);
  });

  it('filters out channels/chats without chatRightsActions and searches archived chats + my_results on query', async() => {
    vi.useFakeTimers();
    const postableGroup = (-10).toPeerId(true);
    const readOnlyChannel = (-20).toPeerId(true);
    const archivedGroup = (-30).toPeerId(true);
    const globalReadOnlyChannel = (-40).toPeerId(true);

    const source = managers(((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
      appMessagesManager: {
        canSendToPeer: vi.fn(async(peerId) => peerId !== readOnlyChannel && peerId !== globalReadOnlyChannel)
      }
    }));
    source.dialogsStorage.getDialogs.mockImplementation(async({filterId, query}) => {
      if(query === 'hoje') {
        if(filterId === 0) {
          return {dialogs: [{index: 10, peerId: readOnlyChannel}], isEnd: true};
        }
        if(filterId === 1) {
          return {dialogs: [{index: 9, peerId: archivedGroup}], isEnd: true};
        }
      }
      return {dialogs: [{index: 10, peerId: postableGroup}, {index: 8, peerId: readOnlyChannel}], isEnd: true};
    });
    source.appUsersManager.searchContacts.mockResolvedValue({
      my_results: [archivedGroup, readOnlyChannel],
      results: [globalReadOnlyChannel]
    });

    const controller = createPeerSelectorController({
      chatRightsActions: ['send_videos'],
      managers: source,
      peerTypes: ['dialogs', 'contacts']
    });
    await controller.loadMore();
    expect(controller.getSnapshot().rows.map(({peerId}) => peerId)).toEqual([postableGroup]);

    controller.setQuery('hoje');
    await vi.advanceTimersByTimeAsync(200);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(source.dialogsStorage.getDialogs).toHaveBeenCalledWith(expect.objectContaining({filterId: 1, query: 'hoje'}));
    expect(controller.getSnapshot().rows.map(({peerId}) => peerId)).toEqual([archivedGroup]);
    expect(controller.getSnapshot().rows.map(({peerId}) => peerId)).not.toContain(readOnlyChannel);
    expect(controller.getSnapshot().rows.map(({peerId}) => peerId)).not.toContain(globalReadOnlyChannel);
  });
});
