import {groupToIconMap, resolveAdminLogEntryModel} from '@components/sidebarRight/tabs/adminRecentActions/logEntryModel';
import {formatDate} from '@helpers/date';
import {fullPeersStore} from '@stores/fullPeers';
import {peersStore} from '@stores/peers';

const peerKey = (peerId) => String(peerId);

function getPeerTitle(peer, fullPeer) {
  const name = [peer?.first_name, peer?.last_name].filter(Boolean).join(' ');
  return name || peer?.title || peer?.username || fullPeer?.private_forward_name || '';
}

export function createAdminRecentActionsPresentation(options = {}) {
  const peers = options.peers || peersStore;
  const fullPeers = options.fullPeers || fullPeersStore;
  const formatTimestamp = options.formatTimestamp || ((timestamp) => (
    formatDate(new Date(timestamp * 1000), {withTime: true, shortMonth: true}).textContent || ''
  ));
  const peerListeners = new Map();
  const fullPeerSubscriptions = new Map();
  const unsubscribePeers = peers.source.subscribe(({change}) => {
    const changed = change?.peerId === undefined ? undefined : peerKey(change.peerId);
    const changedMany = change?.peerIds?.map(peerKey);
    for(const [key, listeners] of peerListeners) {
      if(changed !== undefined && changed !== key) continue;
      if(changedMany && !changedMany.includes(key)) continue;
      [...listeners].forEach((listener) => listener());
    }
  });
  let disposed = false;

  const subscribePeer = (peerId, listener) => {
    if(disposed) return () => {};
    const key = peerKey(peerId);
    let listeners = peerListeners.get(key);
    if(!listeners) {
      listeners = new Set();
      peerListeners.set(key, listeners);
      fullPeerSubscriptions.set(key, fullPeers.getAccessor(peerId).subscribe(() => {
        [...(peerListeners.get(key) || [])].forEach((candidate) => candidate());
      }));
    }
    listeners.add(listener);
    let subscribed = true;
    return () => {
      if(!subscribed) return;
      subscribed = false;
      listeners.delete(listener);
      if(listeners.size) return;
      peerListeners.delete(key);
      fullPeerSubscriptions.get(key)?.();
      fullPeerSubscriptions.delete(key);
    };
  };

  return {
    dispose() {
      if(disposed) return;
      disposed = true;
      unsubscribePeers();
      fullPeerSubscriptions.forEach((unsubscribe) => unsubscribe());
      fullPeerSubscriptions.clear();
      peerListeners.clear();
    },
    formatTimestamp,
    getPeer(peerId) {
      const peer = peers.getPeer(peerId);
      const fullPeer = fullPeers.getCached(peerId);
      return {
        fullPeer,
        peer,
        peerId,
        title: getPeerTitle(peer, fullPeer) || String(peerId)
      };
    },
    resolveEntry(args) {
      const model = resolveAdminLogEntryModel({
        ...args,
        channel: peers.getChat(args.channelId)
      });
      return model ? {group: model.group, icon: groupToIconMap[model.group], model} : undefined;
    },
    subscribePeer
  };
}

export function createAdminRecentActionsNavigation(options) {
  return {
    handleIntent(intent, channelId) {
      if(intent?.type === 'open-participant-permissions') {
        return options.openParticipantPermissions(intent.channelId || channelId, intent.peerId);
      }
      if(intent?.type === 'open-log-message') return options.openLogMessage(intent);
    },
    openActor(channelId, peerId) {
      return options.openParticipantPermissions(channelId, peerId);
    },
    viewChat(payload) {
      return options.viewChat(payload);
    }
  };
}
