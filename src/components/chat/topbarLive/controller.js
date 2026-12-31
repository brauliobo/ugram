import ListenerSetter from '@helpers/listenerSetter';
import {getFullPeerAccessor} from '@stores/fullPeers';
import {getChatAccessor} from '@stores/peers';
import rtmpCallsController from '@lib/calls/rtmpCallsController';
import backend from '@backend';

export function createChatLivePlateController({eventSource, managers}) {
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
    if(!chat?.pFlags?.broadcast || !chat.pFlags.call_active || !chat.pFlags.call_not_empty || !fullPeer?.call) {
      publish({hidden: true, watching: undefined});
      return;
    }
    const fullCall = await backend.calls.getGroupCallFull(fullPeer.call.id);
    if(version !== requestVersion || currentPeerId !== peerId) {
      return;
    }
    const currentCall = rtmpCallsController.currentCall;
    const visible = fullCall?._ === 'groupCall' && fullCall.pFlags.rtmp_stream && currentCall?.peerId !== currentPeerId;
    publish({
      hidden: !visible,
      watching: visible ? fullCall.participants_count : undefined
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

  listeners.add(eventSource)('group_call_update', (call) => {
    const fullPeer = peerId && getFullPeerAccessor(peerId).getSnapshot();
    if(fullPeer?.call && String(fullPeer.call.id) === String(call.id)) {
      void refresh();
    }
  });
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
