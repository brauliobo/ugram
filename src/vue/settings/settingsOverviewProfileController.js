import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import {appSettingsSource} from '@stores/appSettings';
import {fullPeersStore} from '@stores/fullPeers';
import {peersStore} from '@stores/peers';

export const SETTINGS_OVERVIEW_PROFILE_ACTIONS = Object.freeze({
  edit: 'settings-profile-edit',
  logout: 'settings-profile-logout',
  qr: 'settings-profile-qr'
});

function getName(peer) {
  const name = [peer?.first_name, peer?.last_name].filter(Boolean).join(' ');
  return name || peer?.title || peer?.username || '';
}

function getStatus(peer) {
  if(peer?.pFlags?.bot) return {kind: 'bot'};
  const status = peer?.status;
  if(!status) return {kind: 'unknown'};

  switch(status._) {
    case 'userStatusOnline':
      return {expires: status.expires, kind: 'online'};
    case 'userStatusOffline':
      return {kind: 'offline', wasOnline: status.was_online};
    case 'userStatusRecently':
      return {kind: 'recently'};
    case 'userStatusLastWeek':
      return {kind: 'last-week'};
    case 'userStatusLastMonth':
      return {kind: 'last-month'};
    default:
      return {kind: 'unknown'};
  }
}

function getInitials(peer) {
  return [peer?.first_name, peer?.last_name]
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
  const settingsSource = options.appSettings || appSettingsSource;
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
    const settings = settingsSource.get();
    const usernames = getPeerActiveUsernames(peer);
    const photo = fullPeer?.profile_photo || peer?.photo;

    return {
      account: {
        about: fullPeer?.about || '',
        phone: peer?.phone || '',
        premium: !!peer?.pFlags?.premium,
        username: usernames[0] || ''
      },
      actions: ['qr', 'edit', 'logout'].map((id) => createAction(id, peerId, settings)),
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
    loading = true;
    error = undefined;
    publish();
    try {
      await fullPeers.request(peerId, overwrite);
      if(disposed || version !== requestVersion) return getSnapshot();
      loading = false;
      publish();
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

  cleanups.push(
    peers.source.subscribe(publish),
    fullPeerAccessor.subscribe(publish),
    settingsSource.subscribe(publish)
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
