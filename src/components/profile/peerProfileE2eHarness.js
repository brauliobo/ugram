import '@helpers/peerIdPolyfill';
import {getMiddleware} from '@helpers/middleware';
import {createPeerProfileMount} from './peerProfileMount';

function createAvatarController(options) {
  const snapshot = {
    color: 'cyan',
    error: undefined,
    forum: false,
    hasPhoto: false,
    icon: undefined,
    imageError: false,
    imageUrl: undefined,
    initials: 'AS',
    label: 'Aline Santos',
    loading: false,
    monoforum: false,
    peerId: options.peerId,
    size: options.size,
    subscribed: false,
    videoError: undefined,
    videoStartTs: 0,
    videoUrl: undefined
  };
  return {
    dispose() {},
    getSnapshot: () => snapshot,
    imageFailed() {},
    refresh: async() => {},
    subscribe(listener) {
      listener(snapshot);
      return () => {};
    },
    update: async() => {},
    videoFailed() {}
  };
}

function createEventSource() {
  const listeners = new Map();
  return {
    addEventListener(name, listener) {
      const entries = listeners.get(name) || [];
      entries.push(listener);
      listeners.set(name, entries);
    },
    removeEventListener(name, listener) {
      const entries = listeners.get(name) || [];
      listeners.set(name, entries.filter((entry) => entry !== listener));
    }
  };
}

function createFixture() {
  const peerId = 424242..toPeerId(false);
  const peer = {
    _: 'user',
    first_name: 'Aline',
    id: 424242,
    phone: '15551234567',
    pFlags: {},
    status: {_: 'userStatusOnline'},
    username: 'aline_santos'
  };
  const fullPeer = {
    _: 'userFull',
    about: 'Deterministic profile details for the pure Vapor surface.',
    birthday: {day: 12, month: 2, year: 1986},
    common_chats_count: 3,
    pFlags: {phone_calls_available: true},
    saved_music: {
      attributes: [{_: 'documentAttributeAudio', performer: 'Ugram', title: 'Profile theme'}]
    },
    stargifts_count: 1
  };
  const events = createEventSource();
  const actions = {};
  const actionCounts = {};
  for(const action of ['birthday', 'block', 'call', 'message', 'openAvatar', 'openGift', 'openSavedMusic', 'openStories', 'qr', 'toggleMute']) {
    actionCounts[action] = 0;
    actions[action] = () => actionCounts[action]++;
  }
  const managers = {
    appGiftsManager: {getPinnedGifts: async() => [{id: 41, saved: {pFlags: {pinned_to_top: true}}}]},
    appMessagesManager: {togglePeerMute: () => {}},
    appNotificationsManager: {isPeerLocalMuted: async() => false},
    appPeersManager: {isContact: async() => true},
    appProfileManager: {getProfileByPeerId: async() => fullPeer},
    appStoriesManager: {getPeerStories: async() => ({max_read_id: 0, stories: [{id: 8, media: {}}]})},
    appUsersManager: {toggleBlock: () => {}}
  };
  const peerAccessor = Object.assign(() => peer, {subscribe: (listener) => {
    listener(peer);
    return () => {};
  }});
  const fullPeerAccessor = Object.assign(() => fullPeer, {subscribe: (listener) => {
    listener(fullPeer);
    return () => {};
  }});
  return {actions, actionCounts, events, fullPeer, fullPeerAccessor, managers, peer, peerAccessor, peerId};
}

export function mountPeerProfileE2E() {
  const fixture = createFixture();
  let mount;
  let middlewareHelper;
  const createMount = () => {
    middlewareHelper = getMiddleware();
    mount = createPeerProfileMount({
      actions: fixture.actions,
      avatarControllerFactory: createAvatarController,
      eventSource: fixture.events,
      fullPeer: fixture.fullPeer,
      fullPeerAccessor: fixture.fullPeerAccessor,
      managers: fixture.managers,
      middlewareHelper,
      myId: 99..toPeerId(false),
      peer: fixture.peer,
      peerAccessor: fixture.peerAccessor,
      peerId: fixture.peerId,
      setCollapsedOn: document.createElement('div')
    });
    document.body.append(mount.element);
  };
  const destroy = () => {
    mount?.dispose();
    mount = undefined;
    middlewareHelper?.destroy();
    middlewareHelper = undefined;
  };
  createMount();
  window.__peerProfileE2E = {
    actionCounts: fixture.actionCounts,
    destroy,
    mountAgain() {
      destroy();
      createMount();
    },
    mountedCount() {
      return document.querySelectorAll('[data-vue-mount-owner="peer-profile"]').length;
    }
  };
  return window.__peerProfileE2E;
}
