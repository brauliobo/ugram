import {defineDomainContract, command, query, subscribe} from './declare';

export const callsContract = defineDomainContract({
  domain: 'calls',
  methods: {
    // Core 1:1 calls (minimal WhatsApp-compatible feature)
    start: command({feature: 'calls', description: '[page] Allocate stable local callId and begin outgoing 1:1 call'}),
    getPeerSupport: query({feature: 'calls', description: '[page] What a peer can receive; undefined when it cannot be called'}),
    announceCall: command({feature: 'calls', description: '[page] Deliver a pending call to this tab only'}),
    accept: command({feature: 'calls', description: '[page] Accept an incoming 1:1 call'}),
    end: command({feature: 'calls', description: '[page] Decline, cancel (during start/accept), or hang up a 1:1 call'}),
    sendSignal: command({feature: 'calls', description: '[page] Send a neutral WebRTC signal (transport/channels/candidates/mediaState)'}),
    encodeSignal: query({feature: 'calls', description: '[page] Encode neutral WebRTC signal into provider data-channel payload'}),
    decodeSignal: query({feature: 'calls', description: '[page] Decode provider data-channel payload into neutral WebRTC signal'}),
    // Optional 1:1 features
    sendDebugReport: command({feature: 'calls.debugReport', description: 'Upload post-call diagnostic fields; the provider names its own call'}),
    rate: command({feature: 'calls.rating'}),
    clearHistory: command({feature: 'calls.history'}),
    getCallHistory: query({feature: 'calls.history'}),
    getCall: query({feature: 'calls.history'}),
    // Optional E2E verification & frame crypto
    getVerificationEmojis: query({feature: 'calls.e2e', description: 'Derive SAS verification emojis for an active call'}),
    removeConferenceMember: command({feature: 'calls.e2e'}),
    openFrameCrypto: command({feature: 'calls.e2e', description: '[page] Open page-side conference E2E encryption session'}),
    // Group calls (core)
    createGroup: command({feature: 'calls.group', description: '[page] Create a group call or conference call'}),
    updateParticipant: command({feature: 'calls.group', description: 'Edit participant state; the change is announced before the server confirms it'}),
    leavePresentation: command({feature: 'calls.group', description: 'Leave the presentation channel and clear own presentation state'}),
    watchGroupLiveness: subscribe({feature: 'calls.group', description: '[page] Monitor active local sources on 5s cadence and emit GROUP_CALL_REJOIN_NEEDED'}),
    getCachedParticipants: query({feature: 'calls.group'}),
    getGroupCall: query({feature: 'calls.group'}),
    getGroupCallFull: query({feature: 'calls.group'}),
    getGroupCallParticipants: query({feature: 'calls.group'}),
    getGroupCallPreview: query({feature: 'calls.group'}),
    getGroupCallStars: query({feature: 'calls.group.messages'}),
    hangUp: command({feature: 'calls.group'}),
    inviteToGroup: command({feature: 'calls.group', description: '[page] Invite peers to a group call or conference'}),
    joinGroup: command({feature: 'calls.group', description: '[page] Join or renegotiate a group call transport session'}),
    reloadGroupCall: command({feature: 'calls.group', description: '[page] Reload cached group call state for sync recovery'}),
    startScheduledGroupCall: command({feature: 'calls.group'}),
    toggleGroupCallSettings: command({feature: 'calls.group'}),
    toggleGroupCallStartSubscription: command({feature: 'calls.group'}),
    // Granular group sub-features
    getGroupCallJoinAs: query({feature: 'calls.group.joinAs'}),
    getPreferredGroupCallJoinAs: query({feature: 'calls.group.joinAs'}),
    setGroupSender: command({feature: 'calls.group.messages'}),
    declineConferenceInvite: command({feature: 'calls.e2e'}),
    saveDefaultGroupCallJoinAs: command({feature: 'calls.group.joinAs'}),
    exportGroupCallInvite: query({feature: 'calls.group.inviteLink'}),
    editGroupCallTitle: command({feature: 'calls.group.title'}),
    startRecording: command({feature: 'calls.group.recording'}),
    stopRecording: command({feature: 'calls.group.recording'}),
    deleteGroupCallMessages: command({feature: 'calls.group.messages'}),
    deleteGroupCallParticipantMessages: command({feature: 'calls.group.messages'}),
    getCachedGroupCallMessages: query({feature: 'calls.group.messages'}),
    sendGroupCallMessage: command({feature: 'calls.group.messages', description: '[page] Send a group-call or encrypted conference message'}),
    // Livestream (RTMP)
    joinLivestream: command({feature: 'calls.livestream', description: '[page] Join or rejoin a livestream broadcast'}),
    leaveLivestream: command({feature: 'calls.livestream', description: '[page] Leave or discard an active livestream'}),
    getLivestreamState: query({feature: 'calls.livestream', description: '[page] Poll livestream channel availability and liveness'}),
    getLivestreamCredentials: query({feature: 'calls.livestream', description: 'Fetch or revoke livestream ingest URL and stream key'}),
    getLivestreamUrl: query({feature: 'calls.livestream', description: '[page] Build playback URL for an active livestream'})
  }
});
