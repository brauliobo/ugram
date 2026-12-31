import {AdminLogActionKind, ParticipantRole} from '@backend/model/kinds.js';
import canEditAdmin from '@appManagers/utils/chats/canEditAdmin';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import getParticipantRank from '@appManagers/utils/chats/getParticipantRank';
import {isBannedParticipant} from '@appManagers/utils/chats/isBannedParticipant';
import {isParticipantAdmin, isParticipantCreator} from '@appManagers/utils/chats/isParticipantAdmin';

const ADMIN_LOG_ACTION_MAP = Object.freeze({
  channelAdminLogEventActionChangeAbout: AdminLogActionKind.CHANGE_ABOUT,
  channelAdminLogEventActionChangeHistoryTTL: AdminLogActionKind.CHANGE_HISTORY_TTL,
  channelAdminLogEventActionChangeUsername: AdminLogActionKind.CHANGE_USERNAME,
  channelAdminLogEventActionCreateTopic: AdminLogActionKind.CREATE_TOPIC,
  channelAdminLogEventActionDeleteTopic: AdminLogActionKind.DELETE_TOPIC,
  channelAdminLogEventActionEditTopic: AdminLogActionKind.EDIT_TOPIC,
  channelAdminLogEventActionPinTopic: AdminLogActionKind.PIN_TOPIC,
  channelAdminLogEventActionDefaultBannedRights: AdminLogActionKind.DEFAULT_BANNED_RIGHTS,
  channelAdminLogEventActionEditMessage: AdminLogActionKind.EDIT_MESSAGE,
  channelAdminLogEventActionParticipantEditRank: AdminLogActionKind.PARTICIPANT_EDIT_RANK,
  channelAdminLogEventActionParticipantInvite: AdminLogActionKind.PARTICIPANT_INVITE,
  channelAdminLogEventActionParticipantJoinByRequest: AdminLogActionKind.PARTICIPANT_JOIN_BY_REQUEST,
  channelAdminLogEventActionParticipantMute: AdminLogActionKind.PARTICIPANT_MUTE,
  channelAdminLogEventActionParticipantUnmute: AdminLogActionKind.PARTICIPANT_UNMUTE,
  channelAdminLogEventActionParticipantToggleAdmin: AdminLogActionKind.PARTICIPANT_TOGGLE_ADMIN,
  channelAdminLogEventActionParticipantToggleBan: AdminLogActionKind.PARTICIPANT_TOGGLE_BAN,
  channelAdminLogEventActionParticipantVolume: AdminLogActionKind.PARTICIPANT_VOLUME,
  channelAdminLogEventActionToggleSlowMode: AdminLogActionKind.TOGGLE_SLOW_MODE,
  channelAdminLogEventActionUpdatePinned: AdminLogActionKind.UPDATE_PINNED
});

function role(participant) {
  if(!participant) return ParticipantRole.EMPTY;
  switch(participant._) {
    case 'channelParticipantCreator':
    case 'chatParticipantCreator':
      return ParticipantRole.CREATOR;
    case 'channelParticipantAdmin':
    case 'chatParticipantAdmin':
      return ParticipantRole.ADMIN;
    case 'channelParticipantBanned':
      return ParticipantRole.BANNED;
    case 'channelParticipantLeft':
      return ParticipantRole.LEFT;
    case 'channelParticipant':
    case 'channelParticipantSelf':
    case 'chatParticipant':
      return ParticipantRole.MEMBER;
    default:
      return ParticipantRole.EMPTY;
  }
}

export default Object.freeze({
  role,
  isCreator: (participant) => isParticipantCreator(participant),
  isAdmin: (participant) => isParticipantAdmin(participant),
  isBanned: (participant) => !!isBannedParticipant(participant),
  isLeft: (participant) => participant?._ === 'channelParticipantLeft' || !!participant?.pFlags?.left,
  isSelf: (participant) => participant?._ === 'channelParticipantSelf' || !!participant?.pFlags?.self,
  canEdit: (participant) => !!participant?.pFlags?.can_edit,
  isParticipantsForbidden: (participants) => participants?._ === 'chatParticipantsForbidden',
  isCanViewMessages: (participant) => !participant?.banned_rights?.pFlags?.view_messages,
  peerId: (participant) => (participant ? getParticipantPeerId(participant) : undefined),
  rank: (participant) => (participant ? getParticipantRank(participant) : undefined),
  adminLogActionKind: (actionOrEvent) => {
    const action = actionOrEvent?.action || actionOrEvent;
    return (action && ADMIN_LOG_ACTION_MAP[action._]) || AdminLogActionKind.UNKNOWN;
  },
  isAdminLogEvent: (event) => event?._ === 'channelAdminLogEvent',
  canEditAdmin: (chat, participant, myId) => !!(chat && canEditAdmin(chat, participant, myId)),
  createMissing: (chat, userId, inviterId, date) => (chat?._ === 'channel' ? {
    _: 'channelParticipant',
    user_id: userId,
    date
  } : {
    _: 'chatParticipant',
    user_id: userId,
    inviter_id: inviterId,
    date
  })
});
