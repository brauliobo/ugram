import {
  createManagerService,
  requireTelegramProxy,
  subscribeTelegramServicePortEvent
} from '../transport';
import {createTelegramGroupCallTransport} from '../calls/groupCallTransport';

export const callsBindings = Object.freeze({
  announceGroupCallChat: ['appChatsManager', 'announceChat'],
  announceParticipant: ['appGroupCallsManager', 'announceParticipant'],
  createEmptyConferenceCall: ['appCallsManager', 'createEmptyConferenceCall'],
  createGroupCall: ['appGroupCallsManager', 'createGroupCall'],
  deleteGroupCallMessages: ['appGroupCallsManager', 'deleteGroupCallMessages'],
  deleteGroupCallParticipantMessages: ['appGroupCallsManager', 'deleteGroupCallParticipantMessages'],
  editGroupCallTitle: ['appGroupCallsManager', 'editGroupCallTitle'],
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
  refreshConferenceParticipants: ['appGroupCallsManager', 'refreshConferenceParticipants'],
  saveDefaultGroupCallJoinAs: ['appGroupCallsManager', 'saveDefaultGroupCallJoinAs'],
  saveGroupCall: ['appGroupCallsManager', 'saveGroupCall'],
  saveGroupCallMessage: ['appGroupCallsManager', 'saveGroupCallMessage'],
  sendConferenceCallBroadcast: ['appCallsManager', 'sendConferenceCallBroadcast'],
  sendGroupCallEncryptedMessage: ['appGroupCallsManager', 'sendGroupCallEncryptedMessage'],
  sendGroupCallMessage: ['appGroupCallsManager', 'sendGroupCallMessage'],
  startRecording: ['appGroupCallsManager', 'startRecording'],
  startScheduledGroupCall: ['appGroupCallsManager', 'startScheduledGroupCall'],
  stopRecording: ['appGroupCallsManager', 'stopRecording'],
  toggleGroupCallSettings: ['appGroupCallsManager', 'toggleGroupCallSettings'],
  toggleGroupCallStartSubscription: ['appGroupCallsManager', 'toggleGroupCallStartSubscription']
});

export function createCallsService(context, privateTransport) {
  const service = createManagerService(callsBindings, context);
  const groupTransport = createTelegramGroupCallTransport(context);
  return Object.assign(service, {
    start: (options) => privateTransport.start(options),
    accept: (options) => privateTransport.accept(options),
    announceCall: (callId) => privateTransport.announceCall(callId),
    end: (options) => privateTransport.end(options),
    sendSignal: (options) => privateTransport.sendSignal(options),
    encodeSignal: (options) => privateTransport.encodeSignalPayload(options),
    decodeSignal: (options) => privateTransport.decodeSignalPayload(options),
    sendDebugReport: (options) => privateTransport.sendDebugReport(options),
    getPeerSupport: (options) => privateTransport.getPeerSupport(options),
    getVerificationEmojis: (options) => privateTransport.getVerificationEmojis(options),
    updateParticipant: (options) => groupTransport.updateParticipant(options),
    leavePresentation: (options) => groupTransport.leavePresentation(options),
    watchGroupLiveness: (options) => groupTransport.watchGroupLiveness(options),
    leaveRtmpCallStream: (callId, isEnd) => {
      requireTelegramProxy('calls.leaveRtmpCallStream').serviceMessagePort.invokeVoid('leaveRtmpCall', [callId, isEnd]);
    },
    onRtmpStreamDestroyed: (listener) =>
      subscribeTelegramServicePortEvent('rtmpStreamDestroyed', listener),
    onRtmpStreamTime: (listener) =>
      subscribeTelegramServicePortEvent('rtmpStreamTime', listener)
  });
}
