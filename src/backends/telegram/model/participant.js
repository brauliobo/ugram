import {AdminLogActionKind, ChatRight, ParticipantRole} from '@backend/model/kinds.js';
import {userPeerId} from './values';
import {fromRestrictions, toRestrictions} from '../rights';
import removeChatBannedRightsFromParticipant from '@appManagers/utils/chats/removeChatBannedRightsFromParticipant';
import combineParticipantBannedRights from '@appManagers/utils/chats/combineParticipantBannedRights';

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

const isCreator = (member) => member?.role === ParticipantRole.CREATOR;
const isAdmin = (member) => isCreator(member) || member?.role === ParticipantRole.ADMIN;
const isBannedRecord = (member) => member?.role === ParticipantRole.BANNED;
const isRegularMember = (member) => member?.role === ParticipantRole.MEMBER && !member.self;

export function combineBannedRights(chat, rights) {
  return fromRestrictions(combineParticipantBannedRights(chat, toRestrictions(rights)));
}

export default Object.freeze({
  role: (member) => member?.role ?? ParticipantRole.EMPTY,
  isCreator,
  isAdmin,
  isBanned: (member) => isBannedRecord(member) && !!member.left,
  isLeft: (member) => !!member?.left,
  isSelf: (member) => !!member?.self,
  canEdit: (member) => !!member?.canEdit,
  isParticipantsForbidden: (participants) => !!participants?.forbidden,
  isViewMessagesBanned: (member) => !!member?.restrictions?.flags[ChatRight.VIEW_MESSAGES],
  peerId: (member) => member?.peerId,
  rank: (member) => member?.rank || (isCreator(member) ? 1 : isAdmin(member) ? 2 : undefined),
  adminLogActionKind: (actionOrEvent) => {
    const action = actionOrEvent?.action || actionOrEvent;
    return (action && ADMIN_LOG_ACTION_MAP[action._]) || AdminLogActionKind.UNKNOWN;
  },
  isAdminLogEvent: (event) => event?._ === 'channelAdminLogEvent',
  canEditAdmin: (chat, member, myId) => {
    const promotedBy = member?.promotedBy ?? member?.invitedBy;
    return !!chat && (chat.pFlags.creator || (!isCreator(member) && (!promotedBy || promotedBy === myId)));
  },
  createMissing: (chat, userId, inviterId, date) => ({
    role: ParticipantRole.MEMBER, peerId: userPeerId(userId), date, channel: chat?._ === 'channel',
    invitedBy: chat?._ === 'channel' ? undefined : userPeerId(inviterId)
  }),
  isChannelParticipant: (member) => !!member?.channel,
  isBannedRecord,
  isRegularChannelMember: (member) => isRegularMember(member) && !!member.channel,
  isRegularMember,
  promotedByUserId: (member) => member?.role === ParticipantRole.ADMIN ?
    (member.channel ? member.promotedBy : member.invitedBy)?.toUserId() : undefined,
  removeChatBannedRights: (channel, rights) => channel && rights ?
    fromRestrictions(removeChatBannedRightsFromParticipant(channel, toRestrictions(rights))) : rights,
  rightsFlags: (rights) => rights?.flags,
  combineBannedRights,
  hasRightFlag: (rights, key) => !!rights?.flags[key],
  createBanned: ({userId, kickedBy, date}) => ({
    role: ParticipantRole.BANNED, peerId: userPeerId(userId), channel: true, left: true, date,
    removedBy: userPeerId(kickedBy),
    restrictions: {kind: 'restrictions', flags: {[ChatRight.VIEW_MESSAGES]: true}, untilDate: 0}
  }),
  adminLogActionType: (actionOrEvent) => {
    const action = actionOrEvent?.action || actionOrEvent;
    return action?._;
  },
  adminRights: (member) => member?.adminRights,
  bannedRights: (member) => member?.restrictions,
  bannedUntil: (rights) => rights?.untilDate,
  removedByPeerId: (member) => member?.removedBy,
  subscriptionUntil: (member) => member?.subscriptionUntil,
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
  }
});
