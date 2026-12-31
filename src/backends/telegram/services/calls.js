import {
  createManagerService,
  requireTelegramProxy,
  subscribeTelegramServicePortEvent
} from '../transport';

export const callsBindings = Object.freeze({
  acceptCall: ['appCallsManager', 'acceptCall'],
  checkGroupCall: ['appGroupCallsManager', 'checkGroupCall'],
  computeKey: ['appCallsManager', 'computeKey'],
  confirmCall: ['appCallsManager', 'confirmCall'],
  createEmptyConferenceCall: ['appCallsManager', 'createEmptyConferenceCall'],
  createGroupCall: ['appGroupCallsManager', 'createGroupCall'],
  deleteGroupCallMessages: ['appGroupCallsManager', 'deleteGroupCallMessages'],
  deleteGroupCallParticipantMessages: ['appGroupCallsManager', 'deleteGroupCallParticipantMessages'],
  discardCall: ['appCallsManager', 'discardCall'],
  editGroupCallTitle: ['appGroupCallsManager', 'editGroupCallTitle'],
  editParticipant: ['appGroupCallsManager', 'editParticipant'],
  exportGroupCallInvite: ['appGroupCallsManager', 'exportGroupCallInvite'],
  fetchRtmpPart: ['appGroupCallsManager', 'fetchRtmpPart'],
  fetchRtmpState: ['appGroupCallsManager', 'fetchRtmpState'],
  fetchRtmpUrl: ['appGroupCallsManager', 'fetchRtmpUrl'],
  generateDh: ['appCallsManager', 'generateDh'],
  getCachedGroupCallMessages: ['appGroupCallsManager', 'getCachedGroupCallMessages'],
  getCachedParticipants: ['appGroupCallsManager', 'getCachedParticipants'],
  getCall: ['appCallsManager', 'getCall'],
  getCallConfig: ['appCallsManager', 'getCallConfig'],
  getCallHistory: ['appCallsManager', 'getCallHistory'],
  getGroupCall: ['appGroupCallsManager', 'getGroupCall'],
  getGroupCallChainBlocks: ['appCallsManager', 'getGroupCallChainBlocks'],
  getGroupCallFull: ['appGroupCallsManager', 'getGroupCallFull'],
  getGroupCallJoinAs: ['appGroupCallsManager', 'getGroupCallJoinAs'],
  getGroupCallParticipants: ['appGroupCallsManager', 'getGroupCallParticipants'],
  getGroupCallPreview: ['appGroupCallsManager', 'getGroupCallPreview'],
  getGroupCallStars: ['appGroupCallsManager', 'getGroupCallStars'],
  getPreferredGroupCallJoinAs: ['appGroupCallsManager', 'getPreferredGroupCallJoinAs'],
  hangUp: ['appGroupCallsManager', 'hangUp'],
  inviteConferenceCallParticipant: ['appCallsManager', 'inviteConferenceCallParticipant'],
  inviteToGroupCall: ['appGroupCallsManager', 'inviteToGroupCall'],
  joinGroupCall: ['appGroupCallsManager', 'joinGroupCall'],
  leaveGroupCallPresentation: ['appGroupCallsManager', 'leaveGroupCallPresentation'],
  receivedCall: ['appCallsManager', 'receivedCall'],
  refreshConferenceParticipants: ['appGroupCallsManager', 'refreshConferenceParticipants'],
  requestCall: ['appCallsManager', 'requestCall'],
  resolveCallRef: ['appCallsManager', 'getCallInput'],
  saveCallDebug: ['appCallsManager', 'saveCallDebug'],
  saveCallState: ['appCallsManager', 'savePhonePhoneCall'],
  saveDefaultGroupCallJoinAs: ['appGroupCallsManager', 'saveDefaultGroupCallJoinAs'],
  saveGroupCall: ['appGroupCallsManager', 'saveGroupCall'],
  saveGroupCallMessage: ['appGroupCallsManager', 'saveGroupCallMessage'],
  saveParticipant: ['appGroupCallsManager', 'saveApiParticipant'],
  sendConferenceCallBroadcast: ['appCallsManager', 'sendConferenceCallBroadcast'],
  sendGroupCallEncryptedMessage: ['appGroupCallsManager', 'sendGroupCallEncryptedMessage'],
  sendGroupCallMessage: ['appGroupCallsManager', 'sendGroupCallMessage'],
  sendSignalingData: ['appCallsManager', 'sendSignalingData'],
  startRecording: ['appGroupCallsManager', 'startRecording'],
  startScheduledGroupCall: ['appGroupCallsManager', 'startScheduledGroupCall'],
  stopRecording: ['appGroupCallsManager', 'stopRecording'],
  toggleGroupCallSettings: ['appGroupCallsManager', 'toggleGroupCallSettings'],
  toggleGroupCallStartSubscription: ['appGroupCallsManager', 'toggleGroupCallStartSubscription']
});

export function createCallsService(context) {
  const service = createManagerService(callsBindings, context);
  return Object.assign(service, {
    leaveRtmpCallStream: (callId, isEnd) => {
      requireTelegramProxy('calls.leaveRtmpCallStream').serviceMessagePort.invokeVoid('leaveRtmpCall', [callId, isEnd]);
    },
    onRtmpStreamDestroyed: (listener) =>
      subscribeTelegramServicePortEvent('rtmpStreamDestroyed', listener),
    onRtmpStreamTime: (listener) =>
      subscribeTelegramServicePortEvent('rtmpStreamTime', listener)
  });
}
