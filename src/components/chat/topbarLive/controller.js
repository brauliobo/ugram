import ListenerSetter from '@helpers/listenerSetter';
import {getFullPeerAccessor} from '@stores/fullPeers';
import {getChatAccessor} from '@stores/peers';
import rtmpCallsController from '@lib/calls/rtmpCallsController';
import backend, {BACKEND_EVENTS} from '@backend';

export function createChatLivePlateController({eventSource}) {
  const listeners = new ListenerSetter();
  const subscribers = new Set();
  let peerId;
  let peerUnsubscribe;
  let fullPeerUnsubscribe;
  let requestVersion = 0;
  let snapshot = {hidden: true, watching: undefined};

  function publish(patch) {
    const next = {...snapshot, ...patch};
    if(next.hidden === snapshot.hidden && next.watching === snapshot.watching) {
      return;
    }
    snapshot = next;
    subscribers.forEach((subscriber) => subscriber(snapshot));
  }

  function clearSubscriptions() {
    peerUnsubscribe?.();
    fullPeerUnsubscribe?.();
    peerUnsubscribe = undefined;
    fullPeerUnsubscribe = undefined;
  }

  async function refresh() {
    const currentPeerId = peerId;
    const version = ++requestVersion;
    if(!currentPeerId) {
      publish({hidden: true, watching: undefined});
      return;
    }
    const chat = getChatAccessor(currentPeerId.toChatId()).getSnapshot();
    const fullPeer = getFullPeerAccessor(currentPeerId).getSnapshot();
    if(!backend.model.peer.isBroadcast(chat) || !backend.model.peer.hasCallActive(chat) || !backend.model.peer.hasCallNotEmpty(chat) || !fullPeer?.call) {
      publish({hidden: true, watching: undefined});
      return;
    }
    const fullCall = await backend.calls.getGroupCallFull(fullPeer.call.id);
    if(version !== requestVersion || currentPeerId !== peerId) {
      return;
    }
    const currentCall = rtmpCallsController.currentCall;
    const visible = backend.model.call.isGroupCall(fullCall) && backend.model.call.isRtmpStream(fullCall) && currentCall?.peerId !== currentPeerId;
    publish({
      hidden: !visible,
      watching: visible ? backend.model.call.participantsCount(fullCall) : undefined
    });
  }

  function setPeerId(nextPeerId) {
    if(peerId === nextPeerId) {
      return;
    }
    clearSubscriptions();
    peerId = nextPeerId;
    ++requestVersion;
    if(!peerId) {
      void refresh();
      return;
    }
    peerUnsubscribe = getChatAccessor(peerId.toChatId()).subscribe(() => void refresh());
    fullPeerUnsubscribe = getFullPeerAccessor(peerId).subscribe(() => void refresh());
    void refresh();
  }

  listeners.own(eventSource.on(BACKEND_EVENTS.GROUP_CALL_UPDATE, (call) => {
    const fullPeer = peerId && getFullPeerAccessor(peerId).getSnapshot();
    if(fullPeer?.call && String(fullPeer.call.id) === String(call.id)) {
      void refresh();
    }
  }));
  listeners.add(rtmpCallsController)('currentCallChanged', () => void refresh());
  listeners.add(rtmpCallsController)('startedJoining', () => void refresh());

  return {
    getSnapshot: () => snapshot,
    setPeerId,
    subscribe(subscriber) {
      subscribers.add(subscriber);
      subscriber(snapshot);
      return () => subscribers.delete(subscriber);
    },
    dispose() {
      ++requestVersion;
      clearSubscriptions();
      listeners.removeAll();
      subscribers.clear();
    }
  };
}
