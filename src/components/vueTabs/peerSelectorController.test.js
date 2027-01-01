import '@helpers/peerIdPolyfill';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {ChatRight} from '@backend/model';
import {createPeerSelectorController, PEER_SOURCE} from '@components/vueTabs/peerSelectorController';
import {mockBackend} from '@/tests/helpers/mockBackend';

function setupServices(overrides = {}) {
  const services = {
    peers: {
      get: vi.fn().mockResolvedValue({_: 'chat', id: 25, pFlags: {}}),
      ...overrides.peers
    },
    profile: {
      getParticipants: vi.fn().mockResolvedValue({count: 0, participants: []}),
      ...overrides.profile
    },
    contacts: {
      listIds: vi.fn().mockResolvedValue([]),
      search: vi.fn().mockResolvedValue({my_results: [], results: []}),
      ...overrides.contacts
    },
    dialogs: {
      getDialogs: vi.fn().mockResolvedValue({dialogs: [], isEnd: true}),
      ...overrides.dialogs
    },
    ...(overrides.messages ? {messages: overrides.messages} : {})
  };
  mockBackend(services);
  return services;
}

describe('peer selector controller', () => {
  afterEach(() => vi.useRealTimers());

  it('paginates contacts deterministically and enforces peer-only limits', async() => {
    const peerIds = Array.from({length: 55}, (_, index) => index + 1);
    const source = setupServices();
    source.contacts.listIds.mockResolvedValue(peerIds);
    const onLimitReached = vi.fn();
    const controller = createPeerSelectorController({
      initialSelected: ['contacts'],
      limit: 1,
      onLimitReached,
      peerTypes: [PEER_SOURCE.CONTACTS]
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
    const source = setupServices();
    source.contacts.listIds.mockImplementation(({query}) => {
      if(query === 'old') return new Promise((resolve) => resolveOld = resolve);
      return Promise.resolve([2]);
    });
    const controller = createPeerSelectorController({peerTypes: [PEER_SOURCE.CONTACTS]});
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
    const source = setupServices();
    source.contacts.listIds.mockResolvedValue([1]);
    source.contacts.search.mockResolvedValue({my_results: [2], results: [3]});
    const controller = createPeerSelectorController({
      contactsDialogFallback: true,
      peerTypes: [PEER_SOURCE.CONTACTS]
    });
    controller.setQuery('contact');
    await controller.refresh();
    expect(source.contacts.listIds).toHaveBeenCalledWith({query: 'contact'});
    expect(controller.getSnapshot().rows.map(({peerId}) => peerId)).toEqual([1, 2]);
  });

  it('loads dialog and participant pages through backend services', async() => {
    const source = setupServices();
    source.dialogs.getDialogs
      .mockResolvedValueOnce({dialogs: [{_: 'dialog', index: 10, peerId: -4}], isEnd: true})
      .mockResolvedValueOnce({dialogs: [{_: 'dialog', index: 9, peerId: -5}], isEnd: true});
    source.profile.getParticipants.mockResolvedValue({
      count: 1,
      participants: [{_: 'channelParticipantAdmin', user_id: 7}]
    });
    const dialogs = createPeerSelectorController({peerTypes: [PEER_SOURCE.DIALOGS]});
    await dialogs.loadMore();
    expect(dialogs.getSnapshot().rows.map(({peerId}) => peerId)).toEqual([-4]);
    await dialogs.loadMore();
    expect(dialogs.getSnapshot().rows.map(({peerId}) => peerId)).toEqual([-4, -5]);
    expect(source.dialogs.getDialogs).toHaveBeenLastCalledWith(expect.objectContaining({filterId: 1}));
    const participants = createPeerSelectorController({
      channelPeerId: (-42).toPeerId(),
      peerTypes: [PEER_SOURCE.MEMBERS]
    });
    await participants.loadMore();
    expect(participants.getSnapshot().rows[0]).toMatchObject({peerId: 7});
    expect(source.profile.getParticipants).toHaveBeenCalledWith(expect.objectContaining({
      filter: {_: 'channelParticipantsRecent'},
      limit: 50,
      offset: 0
    }));
  });

  it('loads channel contacts first in a dedicated section, deduplicates them from subscribers, and uses search filter on query', async() => {
    const source = setupServices();
    source.profile.getParticipants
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
      peerTypes: [PEER_SOURCE.CONTACT_MEMBERS, PEER_SOURCE.MEMBERS]
    });
    await selector.loadMore();

    expect(selector.getSnapshot().rows).toEqual([
      {participant: {_: 'channelParticipant', user_id: 101, date: 1789229947}, peerId: 101, section: 'contacts'},
      {participant: {_: 'channelParticipantAdmin', user_id: 102, date: 1786318534}, peerId: 102, section: 'contacts'},
      {participant: {_: 'channelParticipant', user_id: 201, date: 1798407504}, peerId: 201, section: 'members'}
    ]);
    expect(source.profile.getParticipants).toHaveBeenNthCalledWith(1, expect.objectContaining({
      filter: {_: 'channelParticipantsContacts', q: ''}
    }));
    expect(source.profile.getParticipants).toHaveBeenNthCalledWith(2, expect.objectContaining({
      filter: {_: 'channelParticipantsRecent'}
    }));
  });

  it('refreshes silently with preserveRows without clearing rows or flashing loading', async() => {
    let resolveRefresh;
    const source = setupServices();
    source.profile.getParticipants
      .mockResolvedValueOnce({
        count: 1,
        participants: [{_: 'channelParticipant', user_id: 101}]
      })
      .mockImplementationOnce(() => new Promise((resolve) => resolveRefresh = resolve));

    const selector = createPeerSelectorController({
      channelPeerId: (-42).toPeerId(),
      peerTypes: [PEER_SOURCE.MEMBERS]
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

    const source = setupServices({
      messages: {
        canSend: vi.fn(async({peerId}) => peerId !== readOnlyChannel && peerId !== globalReadOnlyChannel)
      }
    });
    source.dialogs.getDialogs.mockImplementation(async({filterId, query}) => {
      if(query === 'hoje') {
        if(filterId === 0) {
          return {dialogs: [{_: 'dialog', index: 10, peerId: readOnlyChannel}], isEnd: true};
        }
        if(filterId === 1) {
          return {dialogs: [{_: 'dialog', index: 9, peerId: archivedGroup}], isEnd: true};
        }
      }
      return {dialogs: [{_: 'dialog', index: 10, peerId: postableGroup}, {_: 'dialog', index: 8, peerId: readOnlyChannel}], isEnd: true};
    });
    source.contacts.search.mockResolvedValue({
      my_results: [archivedGroup, readOnlyChannel],
      results: [globalReadOnlyChannel]
    });

    const controller = createPeerSelectorController({
      chatRightsActions: [ChatRight.SEND_VIDEOS],
      peerTypes: [PEER_SOURCE.DIALOGS, PEER_SOURCE.CONTACTS]
    });
    await controller.loadMore();
    expect(controller.getSnapshot().rows.map(({peerId}) => peerId)).toEqual([postableGroup]);

    controller.setQuery('hoje');
    await vi.advanceTimersByTimeAsync(200);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(source.dialogs.getDialogs).toHaveBeenCalledWith(expect.objectContaining({filterId: 1, query: 'hoje'}));
    expect(controller.getSnapshot().rows.map(({peerId}) => peerId)).toEqual([archivedGroup]);
    expect(controller.getSnapshot().rows.map(({peerId}) => peerId)).not.toContain(readOnlyChannel);
    expect(controller.getSnapshot().rows.map(({peerId}) => peerId)).not.toContain(globalReadOnlyChannel);
  });

  it('evaluates isUser synchronously and maps isAnyGroup through backend.peers.get + model.peer', async() => {
    const userPeerId = (15).toPeerId(false);
    const groupPeerId = (-25).toPeerId(true);
    const broadcastPeerId = (-35).toPeerId(true);
    const get = vi.fn(async(peerId) => {
      if(peerId === userPeerId) return {_: 'user', id: 15, pFlags: {}};
      if(peerId === groupPeerId) return {_: 'chat', id: 25, pFlags: {}};
      return {_: 'channel', id: 35, pFlags: {broadcast: true}};
    });
    setupServices({
      peers: {get},
      dialogs: {
        getDialogs: vi.fn().mockResolvedValue({
          dialogs: [
            {_: 'dialog', index: 3, peerId: userPeerId},
            {_: 'dialog', index: 2, peerId: groupPeerId},
            {_: 'dialog', index: 1, peerId: broadcastPeerId}
          ],
          isEnd: true
        })
      }
    });
    const controller = createPeerSelectorController({
      filterPeerTypeBy: ['isAnyGroup', 'isUser'],
      peerTypes: [PEER_SOURCE.DIALOGS]
    });
    await controller.loadMore();

    expect(controller.getSnapshot().rows.map(({peerId}) => peerId)).toEqual([userPeerId, groupPeerId]);
    expect(get).toHaveBeenCalledWith(userPeerId);
    expect(get).toHaveBeenCalledWith(groupPeerId);
    expect(get).toHaveBeenCalledWith(broadcastPeerId);
  });
});
