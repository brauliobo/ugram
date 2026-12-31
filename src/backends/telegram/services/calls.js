import {
  createManagerService,
  requireTelegramProxy,
  subscribeTelegramServicePortEvent
} from '../transport';
import {getTelegramPrivateCallTransport} from '../calls/privateCallTransport';

export const callsBindings = Object.freeze({
  checkGroupCall: ['appGroupCallsManager', 'checkGroupCall'],
  createEmptyConferenceCall: ['appCallsManager', 'createEmptyConferenceCall'],
  createGroupCall: ['appGroupCallsManager', 'createGroupCall'],
  deleteGroupCallMessages: ['appGroupCallsManager', 'deleteGroupCallMessages'],
  deleteGroupCallParticipantMessages: ['appGroupCallsManager', 'deleteGroupCallParticipantMessages'],
  editGroupCallTitle: ['appGroupCallsManager', 'editGroupCallTitle'],
  editParticipant: ['appGroupCallsManager', 'editParticipant'],
  exportGroupCallInvite: ['appGroupCallsManager', 'exportGroupCallInvite'],
  fetchRtmpPart: ['appGroupCallsManager', 'fetchRtmpPart'],
  fetchRtmpState: ['appGroupCallsManager', 'fetchRtmpState'],
  fetchRtmpUrl: ['appGroupCallsManager', 'fetchRtmpUrl'],
  getCachedGroupCallMessages: ['appGroupCallsManager', 'getCachedGroupCallMessages'],
  getCachedParticipants: ['appGroupCallsManager', 'getCachedParticipants'],
  getCall: ['appCallsManager', 'getCall'],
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
  refreshConferenceParticipants: ['appGroupCallsManager', 'refreshConferenceParticipants'],
  saveDefaultGroupCallJoinAs: ['appGroupCallsManager', 'saveDefaultGroupCallJoinAs'],
  saveGroupCall: ['appGroupCallsManager', 'saveGroupCall'],
  saveGroupCallMessage: ['appGroupCallsManager', 'saveGroupCallMessage'],
  saveParticipant: ['appGroupCallsManager', 'saveApiParticipant'],
  sendConferenceCallBroadcast: ['appCallsManager', 'sendConferenceCallBroadcast'],
  sendGroupCallEncryptedMessage: ['appGroupCallsManager', 'sendGroupCallEncryptedMessage'],
  sendGroupCallMessage: ['appGroupCallsManager', 'sendGroupCallMessage'],
  startRecording: ['appGroupCallsManager', 'startRecording'],
  startScheduledGroupCall: ['appGroupCallsManager', 'startScheduledGroupCall'],
  stopRecording: ['appGroupCallsManager', 'stopRecording'],
  toggleGroupCallSettings: ['appGroupCallsManager', 'toggleGroupCallSettings'],
  toggleGroupCallStartSubscription: ['appGroupCallsManager', 'toggleGroupCallStartSubscription']
});

export function createCallsService(context) {
  const service = createManagerService(callsBindings, context);
  const privateTransport = getTelegramPrivateCallTransport(context);
  return Object.assign(service, {
    start: (options) => privateTransport.start(options),
    accept: (options) => privateTransport.accept(options),
    end: (options) => privateTransport.end(options),
    sendSignal: (options) => privateTransport.sendSignal(options),
    sendDebugReport: (options) => privateTransport.sendDebugReport(options),
    getVerificationEmojis: (options) => privateTransport.getVerificationEmojis(options),
    openFrameCrypto: async() => undefined,
    leaveRtmpCallStream: (callId, isEnd) => {
      requireTelegramProxy('calls.leaveRtmpCallStream').serviceMessagePort.invokeVoid('leaveRtmpCall', [callId, isEnd]);
    },
    onRtmpStreamDestroyed: (listener) =>
      subscribeTelegramServicePortEvent('rtmpStreamDestroyed', listener),
    onRtmpStreamTime: (listener) =>
      subscribeTelegramServicePortEvent('rtmpStreamTime', listener)
  });
}
