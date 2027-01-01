/** Documented errors of the phone group-call methods (core.telegram.org/method/phone.*). */
export const CALL_ERRORS = {
  'phone.createGroupCall': {
    CHAT_ADMIN_REQUIRED: 400,
    CREATE_CALL_FAILED: 400,
    GROUPCALL_ALREADY_DISCARDED: 400,
    PEER_ID_INVALID: 400,
    SCHEDULE_DATE_INVALID: 400
  },
  'phone.getGroupCall': {
    GROUPCALL_FORBIDDEN: 403,
    GROUPCALL_INVALID: 400
  },
  'phone.getGroupParticipants': {
    GROUPCALL_FORBIDDEN: 403,
    GROUPCALL_INVALID: 400
  },
  'phone.joinGroupCall': {
    GROUPCALL_ANONYMOUS_FORBIDDEN: 400,
    GROUPCALL_FORBIDDEN: 403,
    GROUPCALL_INVALID: 400,
    GROUPCALL_JOIN_MISSING: 400,
    GROUPCALL_SSRC_DUPLICATE_MUCH: 400,
    JOIN_AS_PEER_INVALID: 400
  },
  'phone.leaveGroupCall': {
    GROUPCALL_INVALID: 400
  },
  'phone.discardGroupCall': {
    GROUPCALL_ALREADY_DISCARDED: 400,
    GROUPCALL_FORBIDDEN: 403,
    GROUPCALL_INVALID: 400
  },
  'phone.editGroupCallParticipant': {
    GROUPCALL_FORBIDDEN: 403,
    GROUPCALL_INVALID: 400,
    PARTICIPANT_JOIN_MISSING: 400,
    USER_VOLUME_INVALID: 400
  },
  'phone.editGroupCallTitle': {
    GROUPCALL_FORBIDDEN: 403,
    GROUPCALL_INVALID: 400
  },
  'phone.toggleGroupCallSettings': {
    GROUPCALL_FORBIDDEN: 403,
    GROUPCALL_INVALID: 400,
    GROUPCALL_NOT_MODIFIED: 400
  },
  'phone.toggleGroupCallRecord': {
    GROUPCALL_FORBIDDEN: 403,
    GROUPCALL_INVALID: 400,
    GROUPCALL_NOT_MODIFIED: 400
  },
  'phone.checkGroupCall': {
    GROUPCALL_INVALID: 400,
    GROUPCALL_JOIN_MISSING: 400
  },
  'phone.getGroupCallJoinAs': {
    PEER_ID_INVALID: 400
  },
  'phone.saveDefaultGroupCallJoinAs': {
    JOIN_AS_PEER_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'phone.exportGroupCallInvite': {
    GROUPCALL_FORBIDDEN: 403,
    GROUPCALL_INVALID: 400,
    PUBLIC_CHANNEL_MISSING: 400
  },
  'phone.inviteToGroupCall': {
    GROUPCALL_FORBIDDEN: 403,
    GROUPCALL_INVALID: 400,
    USER_ALREADY_INVITED: 400
  },
  'phone.joinGroupCallPresentation': {
    GROUPCALL_FORBIDDEN: 403,
    GROUPCALL_INVALID: 400,
    PARTICIPANT_JOIN_MISSING: 400
  },
  'phone.leaveGroupCallPresentation': {
    GROUPCALL_INVALID: 400
  },
  'phone.startScheduledGroupCall': {
    GROUPCALL_ALREADY_STARTED: 400,
    GROUPCALL_FORBIDDEN: 403,
    GROUPCALL_INVALID: 400
  },
  'phone.toggleGroupCallStartSubscription': {
    GROUPCALL_ALREADY_STARTED: 400,
    GROUPCALL_INVALID: 400
  },
  'phone.getGroupCallStars': {
    GROUPCALL_INVALID: 400
  }
};
