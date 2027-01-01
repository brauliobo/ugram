import {CallDiscardReason, CallKind, GroupCallKind} from '@backend/model/kinds.js';
import {EMPTY_LIST, chatPeerId, refPeerId} from './values';

const CALL_KIND_MAP = Object.freeze({
  phoneCallRequested: CallKind.REQUESTED,
  phoneCallWaiting: CallKind.WAITING,
  phoneCallAccepted: CallKind.ACCEPTED,
  phoneCall: CallKind.ACTIVE,
  phoneCallDiscarded: CallKind.DISCARDED,
  phoneCallEmpty: CallKind.EMPTY
});

export const DISCARD_REASON_MAP = Object.freeze({
  phoneCallDiscardReasonBusy: CallDiscardReason.BUSY,
  phoneCallDiscardReasonHangup: CallDiscardReason.HANGUP,
  phoneCallDiscardReasonMissed: CallDiscardReason.MISSED,
  phoneCallDiscardReasonDisconnect: CallDiscardReason.DISCONNECT,
  phoneCallDiscardReasonMigrateConferenceCall: CallDiscardReason.MIGRATE_CONFERENCE
});

const GROUP_CALL_KIND_MAP = Object.freeze({
  groupCall: GroupCallKind.ACTIVE,
  groupCallDiscarded: GroupCallKind.DISCARDED
});

export default Object.freeze({
  joinUrl: (call, peerId) => `tg://voicechat?chat_id=${peerId.toChatId()}&id=${call.id}&access_hash=${call.access_hash}`,
  livestreamShareUrl: (username) => `https://t.me/${username}?livestream`,
  linkTarget: ({chat_id, id}) => chat_id && id ? {peerId: chatPeerId(chat_id), callId: id} : undefined,
  kind: (call) => (call && CALL_KIND_MAP[call._]) || CallKind.EMPTY,
  discardReason: (reason) => (reason && DISCARD_REASON_MAP[reason._]) || CallDiscardReason.UNKNOWN,
  groupCallKind: (call) => (call && GROUP_CALL_KIND_MAP[call._]) || GroupCallKind.EMPTY,
  isPhoneCall: (call) => call?._ === 'phoneCall',
  isRequested: (call) => call?._ === 'phoneCallRequested',
  isAccepted: (call) => call?._ === 'phoneCallAccepted',
  isDiscarded: (call) => call?._ === 'phoneCallDiscarded',
  isGroupCall: (call) => call?._ === 'groupCall',
  isGroupCallDiscarded: (call) => call?._ === 'groupCallDiscarded',
  isGroupCallMessage: (entity) => entity?._ === 'groupCallMessage',
  isRtmpStream: (call) => !!call?.pFlags?.rtmp_stream,
  isP2pAllowed: (call) => !!call?.pFlags?.p2p_allowed,
  needsDebug: (call) => !!call?.pFlags?.need_debug,
  isRecordVideoActive: (call) => !!call?.pFlags?.record_video_active,
  defaultSender: (call) => refPeerId(call?.default_send_as),
  areMessagesEnabled: (call) => !!call?.pFlags?.messages_enabled,
  canChangeMessagesEnabled: (call) => !!call?.pFlags?.can_change_messages_enabled,
  isScheduleStartSubscribed: (call) => !!call?.pFlags?.schedule_start_subscribed,
  isParticipantMuted: (participant) => !!participant?.pFlags?.muted,
  isParticipantMutedByYou: (participant) => !!participant?.pFlags?.muted_by_you,
  canParticipantSelfUnmute: (participant) => !!participant && (!participant.pFlags?.muted || !!participant.pFlags.can_self_unmute),
  isParticipantSelf: (participant) => !!participant?.pFlags?.self,
  isWebrtcConnection: (conn) => conn?._ === 'phoneConnectionWebrtc',
  isConnectionStun: (conn) => !!conn?.pFlags?.stun,
  isConnectionTurn: (conn) => !!conn?.pFlags?.turn,
  isInputGroupCall: (entity) => entity?._ === 'inputGroupCall',
  inputGroupCallAccessHash: (call) => call?.access_hash,
  isJoinMuted: (call) => !!call?.pFlags?.join_muted,
  isParticipantLeft: (participant) => !!participant?.pFlags?.left,
  isCallActive: (call) => !!call?.pFlags?.call_active,
  cloneGroupCall: (call) => call ? {...call, pFlags: {...call.pFlags}} : call,
  participantsCount: (call) => call?.participants_count,
  isHandRaised: (participant) => participant?.raise_hand_rating !== undefined,
  recordingStartedAt: (call) => call?.record_start_date,
  scheduledAt: (call) => call?.schedule_date,
  messageSenderPeerId: (msg) => refPeerId(msg?.from_id),
  participantVideo: (participant, type) => {
    const video = participant?.[type];
    return video && {
      audioSource:  video.audio_source,
      sourceGroups: video.source_groups,
      endpoint:     video.endpoint
    };
  },
  groupCallStarsDetails: (stars) => stars && {
    totalStars: Number(stars.total_stars || 0),
    topDonors: stars.top_donors.map((donor) => ({
      peerId: donor.peer_id ? refPeerId(donor.peer_id) : undefined,
      stars: Number(donor.stars || 0)
    }))
  }
});
