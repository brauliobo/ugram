import {beforeEach, describe, expect, it, vi} from 'vitest';

const state = vi.hoisted(() => {
  const listeners = new Map();
  const eventSource = {
    addEventListener(name, listener) {
      const entries = listeners.get(name) || [];
      entries.push(listener);
      listeners.set(name, entries);
    },
    removeEventListener(name, listener) {
      const entries = listeners.get(name) || [];
      listeners.set(name, entries.filter((entry) => entry !== listener));
    },
    emit(name, value) {
      (listeners.get(name) || []).slice().forEach((listener) => listener(value));
    },
    listenerCount() {
      return [...listeners.values()].reduce((count, entries) => count + entries.length, 0);
    },
    managers: undefined,
    myId: {toString: () => 'u99'}
  };
  const peerId = {
    isUser: () => true,
    toString: () => 'u7',
    toUserId: () => 7
  };
  const peer = {
    _: 'user',
    first_name: 'Aline',
    id: 7,
    phone: '5511999990000',
    pFlags: {},
    status: {_: 'userStatusOnline'},
    username: 'aline'
  };
  const fullPeer = {
    _: 'userFull',
    about: 'Profile bio',
    birthday: {day: 12, month: 2, year: 1986},
    common_chats_count: 2,
    pFlags: {phone_calls_available: true},
    stargifts_count: 1
  };
  const managers = {
    appGiftsManager: {getPinnedGifts: vi.fn(async() => [{id: 41, saved: {pFlags: {pinned_to_top: true}}}])},
    appMessagesManager: {togglePeerMute: vi.fn()},
    appNotificationsManager: {isPeerLocalMuted: vi.fn(async() => false)},
    appPeersManager: {isContact: vi.fn(async() => false)},
    appProfileManager: {getProfileByPeerId: vi.fn(async() => fullPeer)},
    appStoriesManager: {getPeerStories: vi.fn(async() => ({max_read_id: 0, stories: [{id: 3, media: {}}]}))},
    appUsersManager: {addContact: vi.fn(), toggleBlock: vi.fn()}
  };
  eventSource.managers = managers;
  return {eventSource, fullPeer, managers, peer, peerId};
});

vi.mock('@lib/rootScope', () => ({default: state.eventSource}));
vi.mock('@lib/apiManagerProxy', () => ({default: {getPeer: () => state.peer}}));
vi.mock('@stores/peers', () => ({
  getPeer: () => state.peer,
  getPeerAccessor: () => Object.assign(() => state.peer, {subscribe: () => () => {}})
}));
vi.mock('@stores/fullPeers', () => ({
  getCachedFullPeer: () => state.fullPeer,
  getFullPeerAccessor: () => Object.assign(() => state.fullPeer, {subscribe: () => () => {}})
}));
vi.mock('@stores/communities', () => ({communitiesStore: {getCommunityFulls: () => ({})}}));
vi.mock('@components/popups/myQrCode', () => ({default: vi.fn()}));
vi.mock('@helpers/clipboard', () => ({copyTextToClipboard: vi.fn()}));

import {createPeerProfileController} from './peerProfileController';

function createHost() {
  const classes = new Set();
  return {
    classList: {
      add: (name) => classes.add(name),
      contains: (name) => classes.has(name),
      remove: (name) => classes.delete(name)
    },
    hasClass(name) {
      return classes.has(name);
    }
  };
}

describe('peer profile controller', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads profile details, pinned gifts, stories, and actions through neutral managers', async() => {
    const host = createHost();
    const actions = {call: vi.fn(), message: vi.fn(), openSavedMusic: vi.fn()};
    const pinnedGifts = vi.fn();
    const controller = createPeerProfileController({
      actions,
      onPinnedGiftsChange: pinnedGifts,
      peerId: state.peerId,
      setCollapsedOn: host
    }, {
      eventSource: state.eventSource,
      fullPeerAccessor: Object.assign(() => state.fullPeer, {subscribe: () => () => {}}),
      managers: state.managers,
      myId: state.eventSource.myId,
      peerAccessor: Object.assign(() => state.peer, {subscribe: () => () => {}})
    });
    await controller.refresh();
    const snapshot = controller.getSnapshot();

    expect(snapshot.name).toBe('Aline');
    expect(snapshot.username).toBe('@aline');
    expect(snapshot.phone).toContain('+');
    expect(snapshot.about).toBe('Profile bio');
    expect(snapshot.pinnedGifts).toHaveLength(1);
    expect(snapshot.stories).toHaveLength(1);
    expect(snapshot.commonGroupsCount).toBe(2);
    expect(snapshot.capabilities).toMatchObject({call: true, message: true});
    expect(host.hasClass('profile-container')).toBe(true);
    expect(pinnedGifts).toHaveBeenCalledWith(expect.any(Array));

    await controller.runAction('message');
    await controller.runAction('call');
    await controller.runAction('openSavedMusic');
    await controller.runAction('addContact');
    expect(actions.message).toHaveBeenCalledOnce();
    expect(actions.call).toHaveBeenCalledOnce();
    expect(actions.openSavedMusic).toHaveBeenCalledOnce();
    expect(state.managers.appUsersManager.addContact).toHaveBeenCalledWith(7, 'Aline', '', state.peer.phone, false);
    controller.dispose();
  });

  it('makes repeated disposal and stale refreshes harmless', async() => {
    const host = createHost();
    const initialListenerCount = state.eventSource.listenerCount();
    let resolveProfile;
    const managers = {
      ...state.managers,
      appProfileManager: {getProfileByPeerId: vi.fn(() => new Promise((resolve) => resolveProfile = resolve))}
    };
    const controller = createPeerProfileController({peerId: state.peerId, setCollapsedOn: host}, {
      eventSource: state.eventSource,
      fullPeerAccessor: Object.assign(() => undefined, {subscribe: () => () => {}}),
      managers,
      myId: state.eventSource.myId,
      peerAccessor: Object.assign(() => state.peer, {subscribe: () => () => {}})
    });
    const values = [];
    const unsubscribe = controller.subscribe((snapshot) => values.push(snapshot));
    const refresh = controller.refresh();
    controller.dispose();
    controller.dispose();
    resolveProfile?.(state.fullPeer);
    await refresh;

    expect(values.at(-1)?.loading).toBe(true);
    expect(host.hasClass('profile-container')).toBe(false);
    expect(state.eventSource.listenerCount()).toBe(initialListenerCount);
    unsubscribe();
  });

  it('loads recommended bots lazily for bot profiles', async() => {
    const botPeer = {...state.peer, pFlags: {bot: true}};
    const recommended = [{_: 'user', first_name: 'Helper', id: 31, pFlags: {bot: true}, username: 'helper'}];
    const managers = {
      ...state.managers,
      appBotsManager: {getBotRecommendations: vi.fn(async() => ({count: 1, users: recommended}))}
    };
    const controller = createPeerProfileController({peerId: state.peerId}, {
      eventSource: state.eventSource,
      fullPeer: {...state.fullPeer, stargifts_count: 0},
      fullPeerAccessor: Object.assign(() => ({...state.fullPeer, stargifts_count: 0}), {subscribe: () => () => {}}),
      managers,
      myId: state.eventSource.myId,
      peer: botPeer,
      peerAccessor: Object.assign(() => botPeer, {subscribe: () => () => {}})
    });
    await controller.refresh();

    expect(managers.appBotsManager.getBotRecommendations).toHaveBeenCalledWith(state.peerId);
    expect(controller.getSnapshot().recommendedBots).toEqual(recommended);
    expect(controller.getSnapshot().recommendedBotsCount).toBe(1);
    controller.dispose();
  });
});
