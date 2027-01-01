import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import {emojiFingerprint} from '@lib/calls/e2e/emojiFingerprint';
import {
  GROUP_CALL_MICROPHONE_BUTTON_STATE,
  getGroupCallMicrophoneButtonState,
  getGroupCallParticipantMutedState,
  getGroupCallParticipantStatusKey
} from '@components/groupCall/model';
import backend, {BACKEND_EVENTS} from '@backend';

export function createGroupCallController(options) {
  const {instance, eventSource, onChange} = options;
  const participants = new Map();
  let disposed = false;
  let snapshot = {
    closed: false,
    connecting: false,
    fingerprint: [],
    micState: GROUP_CALL_MICROPHONE_BUTTON_STATE.MUTED,
    participantCount: 0,
    participants: [],
    pinnedSource: undefined,
    screenSharing: false,
    title: '',
    videoSharing: false
  };

  function emit() {
    if(!disposed) onChange({...snapshot, participants: [...snapshot.participants]});
  }

  async function titleForPeer(peerId) {
    const peer = await backend.peers.getPeer(peerId);
    return getPeerDisplayName(peer, {fallback: String(peerId)});
  }

  function projectParticipant(participant, previous = {}) {
    const peerId = backend.model.peer.peerId(participant.peer);
    const videos = [];
    for(const type of ['video', 'presentation']) {
      if(!participant[type]) continue;
      const result = instance.getVideoElementFromParticipantByType(participant, type);
      if(result) videos.push({source: result.source, type, video: result.video});
    }
    return {
      about: participant.about || '',
      date: participant.date || 0,
      mutedState: getGroupCallParticipantMutedState(participant),
      peerId,
      self: backend.model.call.isParticipantSelf(participant),
      statusKey: getGroupCallParticipantStatusKey(participant),
      title: previous.title || '',
      videos
    };
  }

  async function updateParticipant(participant) {
    const peerId = backend.model.peer.peerId(participant.peer);
    if(backend.model.call.isParticipantLeft(participant)) {
      participants.delete(peerId);
      sync();
      return;
    }
    const row = projectParticipant(participant, participants.get(peerId));
    participants.set(peerId, row);
    sync();
    if(!row.title) {
      row.title = row.self ? '' : await titleForPeer(peerId);
      if(!disposed && participants.get(peerId) === row) sync();
    }
  }

  async function loadParticipants() {
    const current = await instance.participants;
    if(disposed) return;
    const pendingTitles = [];
    for(const participant of current.values()) {
      const peerId = backend.model.peer.peerId(participant.peer);
      if(backend.model.call.isParticipantLeft(participant)) {
        participants.delete(peerId);
        continue;
      }
      const row = projectParticipant(participant, participants.get(peerId));
      participants.set(peerId, row);
      if(!row.title && !row.self) {
        pendingTitles.push({peerId, row});
      }
    }
    sync();
    if(!pendingTitles.length) return;
    await Promise.all(pendingTitles.map(async({peerId, row}) => {
      const title = await titleForPeer(peerId);
      if(!disposed && participants.get(peerId) === row) {
        row.title = title;
      }
    }));
    if(!disposed) sync();
  }

  async function loadTitle() {
    if(instance.groupCall?.title) snapshot.title = instance.groupCall.title;
    else if(instance.e2e && !instance.chatId) snapshot.title = 'Encrypted call';
    else snapshot.title = await titleForPeer(instance.chatId.toPeerId(true));
    emit();
  }

  function sync() {
    const participant = instance.participant;
    snapshot = {
      ...snapshot,
      closed: instance.state === GROUP_CALL_STATE.CLOSED,
      connecting: instance.state === GROUP_CALL_STATE.CONNECTING,
      micState: participant ? getGroupCallMicrophoneButtonState(participant) : GROUP_CALL_MICROPHONE_BUTTON_STATE.MUTED,
      participantCount: backend.model.call.participantsCount(instance.groupCall) ?? Math.max(participants.size, 1),
      participants: [...participants.values()].sort((a, b) => b.date - a.date),
      pinnedSource: instance.pinnedSource,
      screenSharing: !!instance.isSharingScreen,
      videoSharing: !!instance.isSharingVideo
    };
    emit();
  }

  function onParticipant({groupCallId, participant}) {
    if(String(instance.id) === String(groupCallId)) void updateParticipant(participant);
  }

  async function onTracks({peerId}) {
    if(disposed || !peerId) return;
    const participant = await instance.getParticipantByPeerId(peerId);
    if(!disposed && participant) await updateParticipant(participant);
  }

  function onGroupCallUpdate(groupCall) {
    if(String(instance.id) === String(groupCall.id)) {
      instance.groupCall = groupCall;
      void loadTitle();
      sync();
    }
  }

  function onE2eStatus(status) {
    const hash = status.verification?.emojiHash;
    snapshot.fingerprint = hash ? emojiFingerprint(hash) : [];
    emit();
  }

  let unsubscribes = [];

  function start() {
    instance.addEventListener('state', sync);
    instance.addEventListener('pinned', sync);
    instance.addEventListener('tracks', onTracks);
    if(instance.e2e) instance.addEventListener('e2eStatus', onE2eStatus);
    unsubscribes = [
      eventSource.on(BACKEND_EVENTS.GROUP_CALL_PARTICIPANT, onParticipant),
      eventSource.on(BACKEND_EVENTS.GROUP_CALL_UPDATE, onGroupCallUpdate)
    ];
    onE2eStatus(instance.e2eStatus || {});
    sync();
    void loadTitle();
    void loadParticipants();
  }

  function dispose() {
    if(disposed) return;
    disposed = true;
    instance.removeEventListener('state', sync);
    instance.removeEventListener('pinned', sync);
    instance.removeEventListener('tracks', onTracks);
    if(instance.e2e) instance.removeEventListener('e2eStatus', onE2eStatus);
    unsubscribes.forEach((unsubscribe) => unsubscribe());
    for(const row of participants.values()) {
      for(const media of row.videos) media.video.srcObject = null;
    }
    participants.clear();
  }

  function toggleMute() {
    const participant = instance.participant;
    if(!backend.model.call.canParticipantSelfUnmute(participant)) {
      if(participant && !backend.model.call.isHandRaised(participant)) return instance.changeRaiseHand(true);
      return;
    }
    return instance.toggleMuted();
  }

  return {
    dispose,
    getSnapshot: () => snapshot,
    pin: (source) => instance.pinnedSource === source ? instance.unpinAll() : instance.pinSource(source),
    start,
    toggleMute,
    toggleScreen: () => instance.toggleScreenSharing(),
    toggleVideo: () => instance.toggleVideoSharing()
  };
}
