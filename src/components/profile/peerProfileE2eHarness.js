import '@helpers/peerIdPolyfill';
import {getMiddleware} from '@helpers/middleware';
import {createPeerProfileMount} from './peerProfileMount';
import backend from '@backend';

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
  const backendOverrides = {
    payments: {getPinnedGifts: async() => [{id: 41, saved: {pFlags: {pinned_to_top: true}}}]},
    messages: {togglePeerMute: () => {}, getSearchCounters: async() => []},
    account: {isPeerLocalMuted: async() => false},
    peers: {isContact: async() => true},
    profile: {getProfileByPeerId: async() => fullPeer},
    stories: {getPeerStories: async() => ({max_read_id: 0, stories: [{id: 8, media: {}}]})},
    users: {toggleBlock: () => {}}
  };
  const peerAccessor = Object.assign(() => peer, {subscribe: (listener) => {
    listener(peer);
    return () => {};
  }});
  const fullPeerAccessor = Object.assign(() => fullPeer, {subscribe: (listener) => {
    listener(fullPeer);
    return () => {};
  }});
  return {actions, actionCounts, backendOverrides, events, fullPeer, fullPeerAccessor, peer, peerAccessor, peerId};
}

function patchBackend(overrides) {
  const originals = [];
  for(const [domain, methods] of Object.entries(overrides)) {
    const service = backend[domain];
    if(!service) continue;
    for(const [method, impl] of Object.entries(methods)) {
      originals.push([service, method, service[method]]);
      service[method] = impl;
    }
  }
  return () => {
    for(let i = originals.length - 1; i >= 0; --i) {
      const [service, method, original] = originals[i];
      service[method] = original;
    }
  };
}

export function mountPeerProfileE2E() {
  const fixture = createFixture();
  const restoreBackend = patchBackend(fixture.backendOverrides);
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
    destroy() {
      destroy();
      restoreBackend();
    },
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
