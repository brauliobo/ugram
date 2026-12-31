import {mountVueRegion} from '@/vue';
import GroupCallPopup from '@/vue/call/GroupCallPopup.vue';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import backend from '@backend';

function createEmitter() {
  const listeners = new Map();
  return {
    addEventListener(name, callback) {
      let values = listeners.get(name);
      if(!values) listeners.set(name, values = new Set());
      values.add(callback);
    },
    dispatchEvent(name, value) {
      for(const callback of listeners.get(name) || []) callback(value);
    },
    removeEventListener(name, callback) {
      listeners.get(name)?.delete(callback);
    }
  };
}

function avatarControllerFactory({peerId}) {
  const snapshot = {
    color: 2,
    hasPhoto: false,
    icon: undefined,
    imageError: false,
    imageUrl: undefined,
    initials: peerId === 1 ? 'ME' : 'AR',
    label: peerId === 1 ? 'Me' : 'Aria',
    videoUrl: undefined
  };
  return {
    dispose() {},
    getSnapshot: () => snapshot,
    refresh: async() => {},
    subscribe: () => () => {}
  };
}

export function mountGroupCallE2E() {
  const instance = Object.assign(createEmitter(), {
    changeRaiseHandCalls: 0,
    chatId: 10,
    e2e: false,
    groupCall: {participants_count: 2, title: 'Design room'},
    id: 42,
    isSharingScreen: false,
    isSharingVideo: false,
    participant: undefined,
    pinSource(source) {
      this.pinnedSource = source;
      this.dispatchEvent('pinned', source);
    },
    pinnedSource: undefined,
    state: GROUP_CALL_STATE.MUTED,
    toggleMutedCalls: 0,
    toggleScreenCalls: 0,
    toggleVideoCalls: 0,
    toggleMuted() {
      this.toggleMutedCalls += 1;
    },
    toggleScreenSharing() {
      this.toggleScreenCalls += 1;
    },
    toggleVideoSharing() {
      this.toggleVideoCalls += 1;
    },
    unpinAll() {
      this.pinnedSource = undefined;
      this.dispatchEvent('pinned', undefined);
    }
  });
  const participants = [
    {_: 'groupCallParticipant', date: 2, peer: {_: 'peerUser', user_id: 1}, pFlags: {can_self_unmute: true, muted: true, self: true}},
    {_: 'groupCallParticipant', date: 1, peer: {_: 'peerUser', user_id: 2}, pFlags: {}, video: {source_groups: [{sources: [77]}]}}
  ];
  instance.participant = participants[0];
  instance.participants = Promise.resolve(new Map([[1, participants[0]], [2, participants[1]]]));
  instance.getVideoElementFromParticipantByType = (participant, type) => {
    if(!participant[type]) return;
    const video = document.createElement('video');
    video.dataset.fakeStream = 'true';
    return {source: 77, video};
  };
  instance.changeRaiseHand = () => instance.changeRaiseHandCalls += 1;
  const originalGetPeer = backend.peers.getPeer;
  backend.peers.getPeer = async(peerId) => ({_: 'user', first_name: peerId === 1 ? 'Me' : 'Aria'});
  const host = document.createElement('div');
  host.className = 'group-call-e2e-host';
  host.style.cssText = 'width:760px;height:680px;position:fixed;inset:0;z-index:9999';
  document.body.append(host);
  const handle = mountVueRegion({
    component: GroupCallPopup,
    props: {
      avatarControllerFactory,
      instance,
      middleware: () => true,
      onClose: () => {},
      onLeave: () => instance.leaveCalls = (instance.leaveCalls || 0) + 1,
      onOpenSettings: () => instance.settingsCalls = (instance.settingsCalls || 0) + 1
    },
    target: host
  });
  window.__groupCallVueE2E = {
    destroy() {
      backend.peers.getPeer = originalGetPeer;
      handle.unmount();
      host.remove();
      delete window.__groupCallVueE2E;
    },
    getState: () => ({
      leaveCalls: instance.leaveCalls || 0,
      pinnedSource: instance.pinnedSource,
      settingsCalls: instance.settingsCalls || 0,
      toggleMutedCalls: instance.toggleMutedCalls,
      toggleScreenCalls: instance.toggleScreenCalls,
      toggleVideoCalls: instance.toggleVideoCalls
    }),
    resize(width, height) {
      host.style.width = `${width}px`;
      host.style.height = `${height}px`;
    }
  };
}
