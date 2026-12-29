import ListenerSetter from '@helpers/listenerSetter';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import throttle from '@helpers/schedulers/throttle';
import CALL_STATE from '@lib/calls/callState';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import RTMP_STATE from '@lib/calls/rtmpState';
import apiManagerProxy from '@lib/apiManagerProxy';
import CallInstance from '@lib/calls/callInstance';
import GroupCallInstance from '@lib/calls/groupCallInstance';
import callsController from '@lib/calls/callsController';
import groupCallsController from '@lib/calls/groupCallsController';
import rtmpCallsController, {RtmpCallInstance} from '@lib/calls/rtmpCallsController';
import {callPlateState, privateCallStatus} from './topbarModel';

const emptySnapshot = () => ({
  avatarPeers: [],
  duration: '',
  kind: '',
  live: false,
  muted: undefined,
  participantsCount: 0,
  state: '',
  statusArgs: undefined,
  statusKey: '',
  title: '',
  visible: false
});

async function loadPeerTitle(managers, peerId) {
  const isUser = peerId.isUser();
  const peer = isUser ?
    await managers.appUsersManager.getUser(peerId.toUserId()) :
    await managers.appChatsManager.getChat(peerId.toChatId());
  return getPeerDisplayName(peer, {includeUsername: isUser});
}

export function createCallTopbarController(options) {
  const listeners = new ListenerSetter();
  let instanceListeners;
  let instance;
  let titleVersion = 0;
  let durationTimer;
  let snapshot = emptySnapshot();
  const subscribers = new Set();

  const publish = (patch) => {
    snapshot = {...snapshot, ...patch};
    subscribers.forEach((subscriber) => subscriber(snapshot));
  };

  const kindOf = (value) => value instanceof GroupCallInstance ? 'group' :
    value instanceof RtmpCallInstance ? 'rtmp' : value instanceof CallInstance ? 'private' : '';

  const refreshTitle = async(kind, value) => {
    const version = ++titleVersion;
    let title = '';
    if(kind === 'group') {
      title = value.groupCall?.title || (!value.chatId ? 'Encrypted call' : await loadPeerTitle(options.managers, value.chatId.toPeerId(true)));
    }
    else if(kind === 'private') title = await loadPeerTitle(options.managers, value.interlocutorUserId.toPeerId());
    else if(kind === 'rtmp') title = await loadPeerTitle(options.managers, value.peerId);
    if(version === titleVersion && value === instance) publish({title});
  };

  const refreshConferenceAvatars = async(value) => {
    const participants = await value.participants;
    if(value === instance) publish({avatarPeers: Array.from(participants.keys()).filter(Boolean).slice(0, 3)});
  };

  const refresh = () => {
    const kind = kindOf(instance);
    const state = callPlateState(kind, instance);
    if(!instance || state.closed) {
      publish({state: '', visible: false});
      apiManagerProxy.invoke('toggleUninteruptableActivity', {activity: instance?.constructor?.name, active: false});
      return;
    }
    const patch = {kind, state: state.name, visible: true};
    if(kind === 'private') {
      const status = privateCallStatus(instance);
      Object.assign(patch, {
        avatarPeers: [instance.interlocutorUserId.toPeerId()],
        duration: status.duration,
        muted: instance.isMuted,
        statusArgs: undefined,
        statusKey: status.key
      });
    }
    else if(kind === 'group') {
      const connecting = instance.state === GROUP_CALL_STATE.CONNECTING;
      Object.assign(patch, {
        avatarPeers: instance.chatId ? [instance.chatId.toPeerId(true)] : snapshot.avatarPeers,
        duration: '',
        muted: instance.isMuted,
        participantsCount: instance.groupCall?.participants_count || 1,
        statusArgs: connecting ? undefined : [instance.groupCall?.participants_count || 1],
        statusKey: connecting ? 'VoiceChat.Status.Connecting' : 'VoiceChat.Status.Members'
      });
      if(!instance.chatId) void refreshConferenceAvatars(instance);
    }
    else {
      const playing = instance.state === RTMP_STATE.PLAYING;
      Object.assign(patch, {
        avatarPeers: [instance.peerId],
        duration: '',
        live: true,
        muted: undefined,
        participantsCount: instance.call?.participants_count || 0,
        statusArgs: playing ? [instance.call?.participants_count || 0] : undefined,
        statusKey: playing ? 'Rtmp.Watching' : 'VoiceChat.Status.Connecting'
      });
    }
    publish(patch);
    apiManagerProxy.invoke('toggleUninteruptableActivity', {activity: instance.constructor.name, active: true});
  };

  const setInstance = (next) => {
    if(instance === next) {
      refresh();
      return;
    }
    const previous = instance;
    instanceListeners?.removeAll();
    instanceListeners = undefined;
    instance = next;
    ++titleVersion;
    if(previous) apiManagerProxy.invoke('toggleUninteruptableActivity', {activity: previous.constructor.name, active: false});
    if(!instance) {
      publish(emptySnapshot());
      return;
    }
    instanceListeners = new ListenerSetter();
    instanceListeners.add(instance)('state', refresh);
    if(instance instanceof CallInstance) {
      instanceListeners.add(instance)('muted', refresh);
      instanceListeners.add(instance)('mediaState', refresh);
    }
    void refreshTitle(kindOf(instance), instance);
    refresh();
  };

  const toggleMute = throttle(() => {
    if(instance && !(instance instanceof RtmpCallInstance)) instance.toggleMuted();
  }, 600, true);

  listeners.add(callsController)('instance', ({instance: next}) => {
    if(!instance) setInstance(next);
  });
  listeners.add(callsController)('accepting', setInstance);
  listeners.add(groupCallsController)('instance', setInstance);
  listeners.add(rtmpCallsController)('currentCallChanged', setInstance);
  listeners.add(options.eventSource)('group_call_update', (call) => {
    if(instance instanceof GroupCallInstance && String(instance.id) === String(call.id)) refresh();
  });
  listeners.add(options.eventSource)('group_call_participant', ({groupCallId}) => {
    if(instance instanceof GroupCallInstance && String(instance.id) === String(groupCallId)) void refreshConferenceAvatars(instance);
  });
  durationTimer = window.setInterval(() => {
    if(instance instanceof CallInstance && instance.connectionState === CALL_STATE.CONNECTED) refresh();
  }, 1000);
  setInstance(rtmpCallsController.currentCall || groupCallsController.groupCall || callsController.currentCall);

  return {
    dispose() {
      clearInterval(durationTimer);
      ++titleVersion;
      listeners.removeAll();
      instanceListeners?.removeAll();
      subscribers.clear();
    },
    end() {
      if(instance instanceof RtmpCallInstance) rtmpCallsController.leaveCall();
      else if(instance instanceof GroupCallInstance) instance.hangUp();
      else instance?.hangUp('phoneCallDiscardReasonHangup');
    },
    getInstance: () => instance,
    getSnapshot: () => snapshot,
    setInstance,
    subscribe(subscriber) {
      subscribers.add(subscriber);
      return () => subscribers.delete(subscriber);
    },
    toggleMute
  };
}
