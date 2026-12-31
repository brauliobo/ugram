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
import backend from '@backend';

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
    await backend.users.getUser(peerId.toUserId()) :
    await backend.chats.getChat(peerId.toChatId());
  return getPeerDisplayName(peer, {includeUsername: isUser});
}

function arePeerArraysEqual(prev, next) {
  return prev.length === next.length && prev.every((item, idx) => item === next[idx]);
}

export function createCallTopbarController(options) {
  const listeners = new ListenerSetter();
  let instanceListeners;
  let instance;
  let titleVersion = 0;
  let avatarsVersion = 0;
  let activeActivityName;
  let durationTimer;
  let snapshot = emptySnapshot();
  const subscribers = new Set();

  const publish = (patch) => {
    snapshot = {...snapshot, ...patch};
    subscribers.forEach((subscriber) => subscriber(snapshot));
  };

  const reuseAvatarPeers = (nextPeers) => (
    arePeerArraysEqual(snapshot.avatarPeers, nextPeers) ? snapshot.avatarPeers : nextPeers
  );

  const setUninteruptableActivity = (activity, active) => {
    if(active) {
      if(activeActivityName === activity) return;
      if(activeActivityName) {
        apiManagerProxy.invoke('toggleUninteruptableActivity', {activity: activeActivityName, active: false});
      }
      activeActivityName = activity;
      apiManagerProxy.invoke('toggleUninteruptableActivity', {activity, active: true});
      return;
    }
    const target = activity || activeActivityName;
    if(!target || activeActivityName !== target) return;
    activeActivityName = undefined;
    apiManagerProxy.invoke('toggleUninteruptableActivity', {activity: target, active: false});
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
    const version = ++avatarsVersion;
    const participants = await value.participants;
    if(version !== avatarsVersion || value !== instance) return;
    const nextPeers = Array.from(participants.keys()).filter(Boolean).slice(0, 3);
    if(!arePeerArraysEqual(snapshot.avatarPeers, nextPeers)) {
      publish({avatarPeers: nextPeers});
    }
  };

  const refresh = () => {
    const kind = kindOf(instance);
    const state = callPlateState(kind, instance);
    if(!instance || state.closed) {
      publish({state: '', visible: false});
      setUninteruptableActivity(instance?.constructor?.name, false);
      return;
    }
    const patch = {kind, state: state.name, visible: true};
    if(kind === 'private') {
      const status = privateCallStatus(instance);
      Object.assign(patch, {
        avatarPeers: reuseAvatarPeers([instance.interlocutorUserId.toPeerId()]),
        duration: status.duration,
        muted: instance.isMuted,
        statusArgs: undefined,
        statusKey: status.key
      });
    }
    else if(kind === 'group') {
      const connecting = instance.state === GROUP_CALL_STATE.CONNECTING;
      Object.assign(patch, {
        avatarPeers: instance.chatId ? reuseAvatarPeers([instance.chatId.toPeerId(true)]) : snapshot.avatarPeers,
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
        avatarPeers: reuseAvatarPeers([instance.peerId]),
        duration: '',
        live: true,
        muted: undefined,
        participantsCount: instance.call?.participants_count || 0,
        statusArgs: playing ? [instance.call?.participants_count || 0] : undefined,
        statusKey: playing ? 'Rtmp.Watching' : 'VoiceChat.Status.Connecting'
      });
    }
    publish(patch);
    setUninteruptableActivity(instance.constructor.name, true);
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
    ++avatarsVersion;
    if(previous) setUninteruptableActivity(previous.constructor.name, false);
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
    if(instance instanceof CallInstance && instance.connectionState === CALL_STATE.CONNECTED) {
      const status = privateCallStatus(instance);
      if(status.duration !== snapshot.duration || status.key !== snapshot.statusKey) {
        publish({duration: status.duration, statusKey: status.key});
      }
    }
  }, 1000);
  setInstance(rtmpCallsController.currentCall || groupCallsController.groupCall || callsController.currentCall);

  return {
    dispose() {
      clearInterval(durationTimer);
      ++titleVersion;
      ++avatarsVersion;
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
