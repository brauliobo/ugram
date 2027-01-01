import {createManagerService} from '../transport';
import {createTelegramGroupCallTransport} from '../calls/groupCallTransport';

export const callsBindings = Object.freeze({
  deleteGroupCallMessages: ['appGroupCallsManager', 'deleteGroupCallMessages'],
  deleteGroupCallParticipantMessages: ['appGroupCallsManager', 'deleteGroupCallParticipantMessages'],
  editGroupCallTitle: ['appGroupCallsManager', 'editGroupCallTitle'],
  exportGroupCallInvite: ['appGroupCallsManager', 'exportGroupCallInvite'],
  getCachedGroupCallMessages: ['appGroupCallsManager', 'getCachedGroupCallMessages'],
  getCachedParticipants: ['appGroupCallsManager', 'getCachedParticipants'],
  getCall: ['appCallsManager', 'getCall'],
  rate: ['appCallsManager', 'setCallRating', ({feedbackId, rating, comment, reasons}) =>
    [feedbackId, rating, [comment, ...reasons.map((reason) => '#' + reason)].filter(Boolean).join(' ')]],
  clearHistory: ['appCallsManager', 'deletePhoneCallHistory'],
  getCallHistory: ['appCallsManager', 'getCallHistory'],
  getGroupCall: ['appGroupCallsManager', 'getGroupCall'],
  getGroupCallFull: ['appGroupCallsManager', 'getGroupCallFull'],
  getGroupCallJoinAs: ['appGroupCallsManager', 'getGroupCallJoinAs'],
  getGroupCallParticipants: ['appGroupCallsManager', 'getGroupCallParticipants'],
  getGroupCallPreview: ['appGroupCallsManager', 'getGroupCallPreview'],
  getGroupCallStars: ['appGroupCallsManager', 'getGroupCallStars'],
  getPreferredGroupCallJoinAs: ['appGroupCallsManager', 'getPreferredGroupCallJoinAs'],
  hangUp: ['appGroupCallsManager', 'hangUp'],
  setGroupSender: ['appGroupCallsManager', 'saveDefaultGroupCallSendAs'],
  declineConferenceInvite: ['appCallsManager', 'declineConferenceCallInvite'],
  saveDefaultGroupCallJoinAs: ['appGroupCallsManager', 'saveDefaultGroupCallJoinAs'],
  startRecording: ['appGroupCallsManager', 'startRecording'],
  startScheduledGroupCall: ['appGroupCallsManager', 'startScheduledGroupCall'],
  stopRecording: ['appGroupCallsManager', 'stopRecording'],
  toggleGroupCallSettings: ['appGroupCallsManager', 'toggleGroupCallSettings'],
  toggleGroupCallStartSubscription: ['appGroupCallsManager', 'toggleGroupCallStartSubscription']
});

export function createCallsService(context, privateTransport, e2eSessions, livestreamTransport) {
  const service = createManagerService(callsBindings, context);
  const groupTransport = createTelegramGroupCallTransport(context, e2eSessions);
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
    createGroup: (options) => groupTransport.createGroup(options),
    removeConferenceMember: (callId, peerId) => e2eSessions.getSessionByCallId(callId).removeMember(peerId),
    openFrameCrypto: (options) => groupTransport.openFrameCrypto(options),
    joinGroup: (options) => groupTransport.joinGroup(options),
    reloadGroupCall: (options) => groupTransport.reloadGroupCall(options),
    inviteToGroup: (options) => groupTransport.inviteToGroup(options),
    sendGroupCallMessage: (callId, options) => groupTransport.sendGroupCallMessage(callId, options),
    updateParticipant: (options) => groupTransport.updateParticipant(options),
    leavePresentation: (options) => groupTransport.leavePresentation(options),
    watchGroupLiveness: (options) => groupTransport.watchGroupLiveness(options),
    joinLivestream: (options) => livestreamTransport.joinLivestream(options, context),
    leaveLivestream: (options) => livestreamTransport.leaveLivestream(options, context),
    getLivestreamState: (options) => livestreamTransport.getLivestreamState(options, context),
    getLivestreamCredentials: (options) => livestreamTransport.getLivestreamCredentials(options, context),
    getLivestreamUrl: (options) => livestreamTransport.getLivestreamUrl(options)
  });
}
