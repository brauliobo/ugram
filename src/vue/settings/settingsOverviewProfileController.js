import backend from '@backend';
import {PeerStatusKind} from '@backend/model';
import {fullPeersStore} from '@stores/fullPeers';
import {peersStore} from '@stores/peers';

export const SETTINGS_OVERVIEW_PROFILE_ACTIONS = Object.freeze({
  edit: 'settings-profile-edit',
  music: 'settings-profile-music',
  logout: 'settings-profile-logout',
  qr: 'settings-profile-qr'
});

function getName(peer) {
  const name = [backend.model.peer.firstName(peer), backend.model.peer.lastName(peer)].filter(Boolean).join(' ');
  return name || peer?.title || peer?.username || '';
}

function getStatus(peer) {
  if(backend.model.peer.isBot(peer)) return {kind: 'bot'};
  const status = peer?.status;
  if(!status) return {kind: 'unknown'};

  switch(backend.model.peer.statusKind(peer)) {
    case PeerStatusKind.ONLINE:
      return {expires: status.expires, kind: 'online'};
    case PeerStatusKind.OFFLINE:
      return {kind: 'offline', wasOnline: backend.model.peer.lastSeenAt(peer)};
    case PeerStatusKind.RECENTLY:
      return {kind: 'recently'};
    case PeerStatusKind.LAST_WEEK:
      return {kind: 'last-week'};
    case PeerStatusKind.LAST_MONTH:
      return {kind: 'last-month'};
    default:
      return {kind: 'unknown'};
  }
}

function getInitials(peer) {
  return [backend.model.peer.firstName(peer), backend.model.peer.lastName(peer)]
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toLocaleUpperCase();
}

function createAction(id, peerId, settings) {
  const intent = {peerId, type: SETTINGS_OVERVIEW_PROFILE_ACTIONS[id]};
  if(id === 'qr') intent.themeId = settings.qrCode?.selectedThemeId;
  return {id, intent};
}

export function createSettingsOverviewProfileController(options) {
  const peerId = options.peerId;
  const peers = options.peers || peersStore;
  const fullPeers = options.fullPeers || fullPeersStore;
  const settingsSource = options.appSettings;
  const actionHandlers = options.actions || {};
  const fullPeerAccessor = fullPeers.getAccessor(peerId);
  const listeners = new Set();
  const cleanups = [];
  let disposed = false;
  let error;
  let loading = !fullPeerAccessor();
  let requestVersion = 0;
  let revision = 0;

  const getSnapshot = () => {
    const peer = peers.getPeer(peerId);
    const fullPeer = fullPeerAccessor();
    const settings = settingsSource.getSnapshot();
    const usernames = backend.model.peer.activeUsernames(peer);
    const photo = backend.model.peer.profilePhotos(fullPeer)?.main || peer?.photo;

    return {
      account: {
        about: fullPeer?.about || '',
        phone: peer?.phone || '',
        premium: backend.model.peer.isPremium(peer),
        username: usernames[0] || ''
      },
      actions: ['qr', 'edit', 'music', 'logout'].map((id) => createAction(id, peerId, settings)),
      avatar: {
        hasImage: !!photo,
        initials: getInitials(peer),
        peerId,
        photo
      },
      error,
      loading,
      name: getName(peer),
      peerId,
      revision,
      status: getStatus(peer)
    };
  };

  const publish = () => {
    if(disposed) return;
    revision++;
    const snapshot = getSnapshot();
    [...listeners].forEach((listener) => listener(snapshot));
  };

  const subscribe = (listener) => {
    if(disposed) return () => {};
    listeners.add(listener);
    let subscribed = true;
    return () => {
      if(!subscribed) return;
      subscribed = false;
      listeners.delete(listener);
    };
  };

  const refresh = async(overwrite = false) => {
    if(disposed) return getSnapshot();
    const version = ++requestVersion;
    const needsLoading = !fullPeerAccessor();
    error = undefined;
    if(needsLoading) {
      loading = true;
      publish();
    }
    try {
      await fullPeers.request(peerId, overwrite);
      if(disposed || version !== requestVersion) return getSnapshot();
      if(loading || error !== undefined) {
        loading = false;
        error = undefined;
        publish();
      }
    } catch(nextError) {
      if(disposed || version !== requestVersion) return getSnapshot();
      loading = false;
      error = nextError;
      publish();
    }
    return getSnapshot();
  };

  const runAction = (id) => {
    const action = getSnapshot().actions.find((candidate) => candidate.id === id);
    if(!action) throw new Error(`Unknown settings profile action: ${id}`);
    return actionHandlers[id]?.(action.intent, getSnapshot());
  };

  const peerKey = '' + peerId;
  const unsubscribePeer = typeof peers.getPeerAccessor === 'function' ?
    peers.getPeerAccessor(peerId).subscribe(publish) :
    peers.source.subscribe((event) => {
      const change = event?.change;
      if(change?.peerId !== undefined && '' + change.peerId !== peerKey) return;
      if(change?.peerIds && !change.peerIds.includes(peerKey)) return;
      publish();
    });

  let lastThemeId = settingsSource.getSnapshot()?.qrCode?.selectedThemeId;
  const onSettingsChange = () => {
    const nextThemeId = settingsSource.getSnapshot()?.qrCode?.selectedThemeId;
    if(nextThemeId === lastThemeId) return;
    lastThemeId = nextThemeId;
    publish();
  };

  cleanups.push(
    unsubscribePeer,
    fullPeerAccessor.subscribe(publish),
    settingsSource.subscribe(onSettingsChange, options.lifecycle)
  );

  return {
    dispose() {
      if(disposed) return;
      disposed = true;
      requestVersion++;
      cleanups.splice(0).forEach((cleanup) => cleanup());
      listeners.clear();
    },
    get disposed() {
      return disposed;
    },
    getSnapshot,
    refresh,
    runAction,
    subscribe
  };
}
