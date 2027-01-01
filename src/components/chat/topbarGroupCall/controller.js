import ListenerSetter from '@helpers/listenerSetter';
import {getFullPeerAccessor} from '@stores/fullPeers';
import {getChatAccessor} from '@stores/peers';
import groupCallsController from '@lib/calls/groupCallsController';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import backend, {BACKEND_EVENTS} from '@backend';

const PREVIEW_AVATARS_COUNT = 3;

export function createChatGroupCallPlateController(options) {
  const listeners = new ListenerSetter();
  let fullPeerUnsubscribe;
  let peerUnsubscribe;
  let peerId;
  let requestVersion = 0;
  let snapshot = {hidden: true, participantPeerIds: [], participantsCount: 0, title: ''};
  const subscribers = new Set();

  const publish = (patch) => {
    const next = {...snapshot, ...patch};
    if(next.hidden === snapshot.hidden &&
      next.participantsCount === snapshot.participantsCount &&
      next.title === snapshot.title &&
      next.participantPeerIds.length === snapshot.participantPeerIds.length &&
      next.participantPeerIds.every((id, index) => id === snapshot.participantPeerIds[index])) return;
    snapshot = next;
    subscribers.forEach((subscriber) => subscriber(snapshot));
  };

  const clearPeerSubscriptions = () => {
    fullPeerUnsubscribe?.();
    peerUnsubscribe?.();
    fullPeerUnsubscribe = peerUnsubscribe = undefined;
  };

  const refresh = async() => {
    const currentPeerId = peerId;
    const version = ++requestVersion;
    if(!currentPeerId) {
      publish({hidden: true, participantPeerIds: [], participantsCount: 0, title: ''});
      return;
    }

    const chat = getChatAccessor(currentPeerId.toChatId()).getSnapshot();
    const fullPeer = getFullPeerAccessor(currentPeerId).getSnapshot();
    const callId = fullPeer?.call?.id;
    const active = !!(backend.model.peer.hasCallActive(chat) && backend.model.peer.hasCallNotEmpty(chat) && callId !== undefined);
    if(!active) {
      publish({hidden: true, participantPeerIds: [], participantsCount: 0, title: ''});
      return;
    }

    const preview = await backend.calls.getGroupCallPreview(callId, PREVIEW_AVATARS_COUNT);
    if(version !== requestVersion || currentPeerId !== peerId) return;
    const call = preview.call;
    const current = groupCallsController.groupCall;
    const visible = backend.model.call.isGroupCall(call) && !backend.model.call.isRtmpStream(call) && current?.chatId !== currentPeerId.toChatId();
    publish({
      hidden: !visible,
      participantPeerIds: visible ? preview.peerIds || [] : [],
      participantsCount: visible ? backend.model.call.participantsCount(call) : 0,
      title: visible ? call.title || '' : ''
    });
  };

  const setPeerId = (nextPeerId) => {
    if(peerId === nextPeerId) return;
    clearPeerSubscriptions();
    peerId = nextPeerId;
    ++requestVersion;
    if(!peerId) {
      void refresh();
      return;
    }
    peerUnsubscribe = getChatAccessor(peerId.toChatId()).subscribe(() => void refresh());
    fullPeerUnsubscribe = getFullPeerAccessor(peerId).subscribe(() => void refresh());
    void refresh();
  };

  const matchesCurrentCallId = (callId) => {
    if(!peerId || callId === undefined || callId === null) return false;
    const fullPeer = getFullPeerAccessor(peerId).getSnapshot();
    return fullPeer?.call?.id !== undefined && String(fullPeer.call.id) === String(callId);
  };

  listeners.add(groupCallsController)('instance', () => void refresh());
  listeners.own(options.eventSource.on(BACKEND_EVENTS.GROUP_CALL_UPDATE, (call) => {
    if(matchesCurrentCallId(call?.id)) void refresh();
  }));
  listeners.own(options.eventSource.on(BACKEND_EVENTS.GROUP_CALL_PARTICIPANT, (payload) => {
    if(matchesCurrentCallId(payload?.groupCallId)) void refresh();
  }));

  return {
    dispose() {
      ++requestVersion;
      clearPeerSubscriptions();
      listeners.removeAll();
      subscribers.clear();
    },
    getSnapshot: () => snapshot,
    setPeerId,
    subscribe(subscriber) {
      subscribers.add(subscriber);
      return () => subscribers.delete(subscriber);
    }
  };
}

export function normalizeCurrentGroupCall(instance) {
  return instance?.state === GROUP_CALL_STATE.CLOSED ? undefined : instance;
}
