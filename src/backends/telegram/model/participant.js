import {AdminLogActionKind, ParticipantRole} from '@backend/model/kinds.js';
import canEditAdmin from '@appManagers/utils/chats/canEditAdmin';
import combineParticipantBannedRights from '@appManagers/utils/chats/combineParticipantBannedRights';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import getParticipantRank from '@appManagers/utils/chats/getParticipantRank';
import {isBannedParticipant} from '@appManagers/utils/chats/isBannedParticipant';
import {isParticipantAdmin, isParticipantCreator} from '@appManagers/utils/chats/isParticipantAdmin';
import removeChatBannedRightsFromParticipant from '@appManagers/utils/chats/removeChatBannedRightsFromParticipant';
import {chatPeerId, userPeerId} from './values';
import {mapRightFlagsFromTelegram, toTelegramRight} from '../rights';

const ADMIN_LOG_ACTION_MAP = Object.freeze({
  channelAdminLogEventActionChangeAbout: AdminLogActionKind.CHANGE_ABOUT,
  channelAdminLogEventActionChangeHistoryTTL: AdminLogActionKind.CHANGE_HISTORY_TTL,
  channelAdminLogEventActionChangeUsername: AdminLogActionKind.CHANGE_USERNAME,
  channelAdminLogEventActionChangeTitle: AdminLogActionKind.CHANGE_TITLE,
  channelAdminLogEventActionChangePhoto: AdminLogActionKind.CHANGE_PHOTO,
  channelAdminLogEventActionChangeStickerSet: AdminLogActionKind.CHANGE_STICKER_SET,
  channelAdminLogEventActionChangeLinkedChat: AdminLogActionKind.CHANGE_LINKED_CHAT,
  channelAdminLogEventActionChangeLocation: AdminLogActionKind.CHANGE_LOCATION,
  channelAdminLogEventActionChangeAvailableReactions: AdminLogActionKind.CHANGE_AVAILABLE_REACTIONS,
  channelAdminLogEventActionChangeUsernames: AdminLogActionKind.CHANGE_USERNAMES,
  channelAdminLogEventActionChangePeerColor: AdminLogActionKind.CHANGE_PEER_COLOR,
  channelAdminLogEventActionChangeProfilePeerColor: AdminLogActionKind.CHANGE_PROFILE_PEER_COLOR,
  channelAdminLogEventActionChangeWallpaper: AdminLogActionKind.CHANGE_WALLPAPER,
  channelAdminLogEventActionChangeEmojiStatus: AdminLogActionKind.CHANGE_EMOJI_STATUS,
  channelAdminLogEventActionChangeEmojiStickerSet: AdminLogActionKind.CHANGE_EMOJI_STICKER_SET,
  channelAdminLogEventActionCreateTopic: AdminLogActionKind.CREATE_TOPIC,
  channelAdminLogEventActionDeleteTopic: AdminLogActionKind.DELETE_TOPIC,
  channelAdminLogEventActionEditTopic: AdminLogActionKind.EDIT_TOPIC,
  channelAdminLogEventActionPinTopic: AdminLogActionKind.PIN_TOPIC,
  channelAdminLogEventActionDefaultBannedRights: AdminLogActionKind.DEFAULT_BANNED_RIGHTS,
  channelAdminLogEventActionDeleteMessage: AdminLogActionKind.DELETE_MESSAGE,
  channelAdminLogEventActionEditMessage: AdminLogActionKind.EDIT_MESSAGE,
  channelAdminLogEventActionSendMessage: AdminLogActionKind.SEND_MESSAGE,
  channelAdminLogEventActionStopPoll: AdminLogActionKind.STOP_POLL,
  channelAdminLogEventActionStartGroupCall: AdminLogActionKind.START_GROUP_CALL,
  channelAdminLogEventActionDiscardGroupCall: AdminLogActionKind.DISCARD_GROUP_CALL,
  channelAdminLogEventActionExportedInviteDelete: AdminLogActionKind.EXPORTED_INVITE_DELETE,
  channelAdminLogEventActionExportedInviteRevoke: AdminLogActionKind.EXPORTED_INVITE_REVOKE,
  channelAdminLogEventActionExportedInviteEdit: AdminLogActionKind.EXPORTED_INVITE_EDIT,
  channelAdminLogEventActionParticipantJoin: AdminLogActionKind.PARTICIPANT_JOIN,
  channelAdminLogEventActionParticipantLeave: AdminLogActionKind.PARTICIPANT_LEAVE,
  channelAdminLogEventActionParticipantJoinByInvite: AdminLogActionKind.PARTICIPANT_JOIN_BY_INVITE,
  channelAdminLogEventActionParticipantSubExtend: AdminLogActionKind.PARTICIPANT_SUB_EXTEND,
  channelAdminLogEventActionParticipantEditRank: AdminLogActionKind.PARTICIPANT_EDIT_RANK,
  channelAdminLogEventActionParticipantInvite: AdminLogActionKind.PARTICIPANT_INVITE,
  channelAdminLogEventActionParticipantJoinByRequest: AdminLogActionKind.PARTICIPANT_JOIN_BY_REQUEST,
  channelAdminLogEventActionParticipantMute: AdminLogActionKind.PARTICIPANT_MUTE,
  channelAdminLogEventActionParticipantUnmute: AdminLogActionKind.PARTICIPANT_UNMUTE,
  channelAdminLogEventActionParticipantToggleAdmin: AdminLogActionKind.PARTICIPANT_TOGGLE_ADMIN,
  channelAdminLogEventActionParticipantToggleBan: AdminLogActionKind.PARTICIPANT_TOGGLE_BAN,
  channelAdminLogEventActionParticipantVolume: AdminLogActionKind.PARTICIPANT_VOLUME,
  channelAdminLogEventActionToggleInvites: AdminLogActionKind.TOGGLE_INVITES,
  channelAdminLogEventActionToggleSignatures: AdminLogActionKind.TOGGLE_SIGNATURES,
  channelAdminLogEventActionTogglePreHistoryHidden: AdminLogActionKind.TOGGLE_PRE_HISTORY_HIDDEN,
  channelAdminLogEventActionToggleGroupCallSetting: AdminLogActionKind.TOGGLE_GROUP_CALL_SETTING,
  channelAdminLogEventActionToggleNoForwards: AdminLogActionKind.TOGGLE_NO_FORWARDS,
  channelAdminLogEventActionToggleForum: AdminLogActionKind.TOGGLE_FORUM,
  channelAdminLogEventActionToggleAntiSpam: AdminLogActionKind.TOGGLE_ANTI_SPAM,
  channelAdminLogEventActionToggleSignatureProfiles: AdminLogActionKind.TOGGLE_SIGNATURE_PROFILES,
  channelAdminLogEventActionToggleAutotranslation: AdminLogActionKind.TOGGLE_AUTOTRANSLATION,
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
  isViewMessagesBanned: (participant) => !!participant?.banned_rights?.pFlags?.view_messages,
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
  }),
  isChannelParticipant: (participant) => !!participant && typeof participant === 'object' && String(participant._).startsWith('channelParticipant'),
  isBannedRecord: (participant) => participant?._ === 'channelParticipantBanned',
  isRegularChannelMember: (participant) => participant?._ === 'channelParticipant',
  isRegularMember: (participant) => participant?._ === 'channelParticipant' || participant?._ === 'chatParticipant',
  promotedByUserId: (participant) => {
    if(participant?._ === 'channelParticipantAdmin') return participant.promoted_by;
    if(participant?._ === 'chatParticipantAdmin') return participant.inviter_id;
    return undefined;
  },
  createAdmin: ({userId, promotedBy, date, rights, canEdit = true}) => ({
    _: 'channelParticipantAdmin',
    pFlags: canEdit ? {can_edit: true} : {},
    user_id: userId,
    promoted_by: promotedBy,
    date,
    admin_rights: rights
  }),
  createMember: ({userId, date}) => ({
    _: 'channelParticipant',
    user_id: userId,
    date
  }),
  removeChatBannedRights: (channel, rights) => (channel && rights ? removeChatBannedRightsFromParticipant(channel, rights) : rights),
  rightsFlags: (rights) => (rights?.pFlags ? mapRightFlagsFromTelegram(rights.pFlags) : undefined),
  combineBannedRights: (chat, rights) => combineParticipantBannedRights(chat, rights),
  hasRightFlag: (rights, key) => !!rights?.pFlags?.[toTelegramRight(key)],
  createBanned: ({userId, kickedBy, date}) => ({
    _: 'channelParticipantBanned',
    pFlags: {left: true},
    peer: {
      _: 'peerUser',
      user_id: userId
    },
    kicked_by: kickedBy,
    date,
    banned_rights: {
      _: 'chatBannedRights',
      pFlags: {view_messages: true},
      until_date: 0
    }
  }),
  adminLogActionType: (actionOrEvent) => {
    const action = actionOrEvent?.action || actionOrEvent;
    return action?._;
  },
  adminRights: (participant) => participant?.admin_rights,
  bannedRights: (participant) => participant?.banned_rights,
  bannedUntil: (rights) => rights?.until_date,
  removedByPeerId: (participant) => userPeerId(participant?.kicked_by),
  subscriptionUntil: (participant) => participant?.subscription_until_date,
  adminLogChange: (actionOrEvent) => {
    const action = actionOrEvent?.action || actionOrEvent;
    return action && {
      previous: action.prev_value ?? action.prev_participant ?? action.prev_message ?? action.prev_topic ??
        action.prev_rank ?? action.prev_banned_rights ?? action.prev_photo ?? action.prev_invite,
      next: action.new_value ?? action.new_participant ?? action.new_message ?? action.new_topic ??
        action.new_rank ?? action.new_banned_rights ?? action.new_photo ?? action.new_invite,
      userPeerId: userPeerId(action.user_id),
      approvedByPeerId: userPeerId(action.approved_by),
      joinMuted: action.join_muted
    };
  },
  updateDetails: (update) => update && {
    chatPeerId: chatPeerId(update.channel_id ?? update.chat_id),
    userPeerId: userPeerId(update.user_id),
    previous: update.prev_participant,
    next: update.new_participant
  }
});
