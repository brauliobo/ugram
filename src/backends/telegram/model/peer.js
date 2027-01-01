import canOpenBotAdminEditor from '@appManagers/utils/bots/canOpenBotAdminEditor';
import getBotAdminRightsForChat from '@appManagers/utils/bots/getBotAdminRightsForChat';
import getBotExistingAdminRights from '@appManagers/utils/bots/getBotExistingAdminRights';
import hasBotAdminRights from '@appManagers/utils/bots/hasBotAdminRights';
import limitBotAdminRightsUtil from '@appManagers/utils/bots/limitBotAdminRights';
import mergeBotAdminRights from '@appManagers/utils/bots/mergeBotAdminRights';
import getBotAddToChatScopeUtil from '@appManagers/utils/bots/getBotAddToChatScope';
import parseBotAdminRightsUtil from '@appManagers/utils/bots/parseBotAdminRights';
import canRemoveCommunityPeerUtil from '@appManagers/utils/communities/canRemovePeer';
import {combineBannedRights} from './participant';
import {toMember} from '../participants';
import {
  fromAdminRights,
  toAdminRights,
  toRestrictions,
  mapRightFlagsToTelegram,
  toTelegramBusinessBotRight,
  toTelegramRight
} from '../rights';
import {
  AttachMenuPeerKind,
  BusinessScheduleKind,
  ChatRight,
  EmojiGroupKind,
  EmojiStatusKind,
  PeerActionKind,
  PeerFullKind,
  PeerKind,
  PeerRefKind,
  PeerStatusKind,
  ProfileTabKind,
  SpecialPeerKind,
  StatsKind
} from '@backend/model/kinds.js';
import {
  HIDDEN_PEER_ID,
  REPLIES_HIDDEN_CHANNEL_ID,
  REPLIES_PEER_ID,
  SERVICE_PEER_ID,
  T_ME_PREFIXES,
  VERIFICATION_CODES_BOT_ID
} from '../constants';
import getGroupStickerSet from '@appManagers/utils/chats/getGroupStickerSet';
import getParticipantsCount from '@appManagers/utils/chats/getParticipantsCount';
import hasRights from '@appManagers/utils/chats/hasRights';
import canClearHistoryUtil from '@appManagers/utils/chats/canClearHistory';
import canReportBotUtil from '@appManagers/utils/bots/canReportBot';
import getAddBotToChatAction from '@appManagers/utils/bots/getAddBotToChatAction';
import isCommunityUtil from '@appManagers/utils/communities/isCommunity';
import getLinkedCommunityId from '@appManagers/utils/communities/getLinkedCommunityId';
import {getCommunityAddMode} from '@appManagers/utils/communities/communityAddMode';
import getCommunityLinkedPeerKind from '@appManagers/utils/communities/getCommunityLinkedPeerKind';
import isCommunityAdminCandidate from '@appManagers/utils/communities/isAdminCandidate';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import getPeerEditableUsername from '@appManagers/utils/peers/getPeerEditableUsername';
import {
  getPeerAvatarColorByPeer,
  getPeerColorIndexById,
  getPeerColorIndexByPeer,
  getPeerColorsByPeer
} from '@appManagers/utils/peers/getPeerColorById';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import getPeerPhoto from '@appManagers/utils/peers/getPeerPhoto';
import isCollectibleUsername from '@appManagers/utils/peers/isCollectibleUsername';
import isPeerRestricted from '@appManagers/utils/peers/isPeerRestricted';
import canSendToUser from '@appManagers/utils/users/canSendToUser';
import peerDetails from './peerDetails';

const ATTACH_MENU_PEER_KIND_MAP = Object.freeze({
  attachMenuPeerTypeSameBotPM: AttachMenuPeerKind.SAME_BOT_PM,
  attachMenuPeerTypeBotPM: AttachMenuPeerKind.BOT_PM,
  attachMenuPeerTypePM: AttachMenuPeerKind.PM,
  attachMenuPeerTypeChat: AttachMenuPeerKind.CHAT,
  attachMenuPeerTypeBroadcast: AttachMenuPeerKind.BROADCAST
});

const PEER_KIND_MAP = Object.freeze({
  user: PeerKind.USER,
  chat: PeerKind.GROUP,
  chatForbidden: PeerKind.GROUP,
  channel: PeerKind.CHANNEL,
  channelForbidden: PeerKind.CHANNEL,
  community: PeerKind.COMMUNITY,
  communityForbidden: PeerKind.COMMUNITY,
  userEmpty: PeerKind.EMPTY,
  chatEmpty: PeerKind.EMPTY
});

const PEER_REF_KIND_MAP = Object.freeze({
  peerUser: PeerRefKind.USER,
  peerChat: PeerRefKind.CHAT,
  peerChannel: PeerRefKind.CHANNEL
});

const PEER_FULL_KIND_MAP = Object.freeze({
  userFull: PeerFullKind.USER,
  chatFull: PeerFullKind.CHAT,
  channelFull: PeerFullKind.CHANNEL,
  communityFull: PeerFullKind.COMMUNITY
});

const STATUS_KIND_MAP = Object.freeze({
  userStatusOnline: PeerStatusKind.ONLINE,
  userStatusOffline: PeerStatusKind.OFFLINE,
  userStatusRecently: PeerStatusKind.RECENTLY,
  userStatusLastWeek: PeerStatusKind.LAST_WEEK,
  userStatusLastMonth: PeerStatusKind.LAST_MONTH
});

const EMOJI_STATUS_KIND_MAP = Object.freeze({
  emojiStatus: EmojiStatusKind.REGULAR,
  emojiStatusUntil: EmojiStatusKind.REGULAR,
  emojiStatusCollectible: EmojiStatusKind.COLLECTIBLE,
  emojiStatusEmpty: EmojiStatusKind.EMPTY
});

const EMOJI_GROUP_KIND_MAP = Object.freeze({
  emojiGroup: EmojiGroupKind.REGULAR,
  emojiGroupPremium: EmojiGroupKind.PREMIUM,
  emojiGroupGreeting: EmojiGroupKind.GREETING
});

const BUSINESS_SCHEDULE_MAP = Object.freeze({
  businessAwayMessageScheduleAlways: BusinessScheduleKind.ALWAYS,
  businessAwayMessageScheduleCustom: BusinessScheduleKind.CUSTOM,
  businessAwayMessageScheduleOutsideWorkHours: BusinessScheduleKind.OUTSIDE_WORK_HOURS
});

const SPECIAL_PEER_KINDS = new Map([
  [REPLIES_PEER_ID, SpecialPeerKind.REPLIES],
  [SERVICE_PEER_ID, SpecialPeerKind.SERVICE],
  [VERIFICATION_CODES_BOT_ID, SpecialPeerKind.VERIFICATION_CODES],
  [HIDDEN_PEER_ID, SpecialPeerKind.HIDDEN_AUTHOR],
  [-REPLIES_HIDDEN_CHANNEL_ID, SpecialPeerKind.HIDDEN_REPLIES]
]);

const STATS_KIND_MAP = Object.freeze({
  'stats.broadcastStats': StatsKind.BROADCAST,
  'stats.megagroupStats': StatsKind.SUPERGROUP,
  statsGraph: StatsKind.GRAPH,
  statsGraphAsync: StatsKind.GRAPH_ASYNC,
  statsGraphError: StatsKind.GRAPH_ERROR,
  statsAbsValueAndPrev: StatsKind.ABS_VALUE,
  statsPercentValue: StatsKind.PERCENT_VALUE,
  statsGroupTopAdmin: StatsKind.TOP_ADMIN,
  statsGroupTopPoster: StatsKind.TOP_POSTER,
  postInteractionCountersMessage: StatsKind.INTERACTION_MESSAGE,
  postInteractionCountersStory: StatsKind.INTERACTION_STORY
});

function kind(peer) {
  if(!peer) return PeerKind.EMPTY;
  return PEER_KIND_MAP[peer._] || PeerKind.EMPTY;
}

function refKind(peerRef) {
  if(!peerRef) return PeerRefKind.EMPTY;
  return PEER_REF_KIND_MAP[peerRef._] || PeerRefKind.EMPTY;
}

function fullKind(fullPeer) {
  if(!fullPeer) return PeerFullKind.EMPTY;
  return PEER_FULL_KIND_MAP[fullPeer._] || PeerFullKind.EMPTY;
}

function isEmpty(peer) {
  return !peer || peer._ === 'userEmpty' || peer._ === 'chatEmpty';
}

function isForbidden(peer) {
  return !!peer && (
    peer._ === 'chatForbidden' ||
    peer._ === 'channelForbidden' ||
    peer._ === 'communityForbidden'
  );
}

function isUser(peer) {
  return peer?._ === 'user';
}

function isChat(peer) {
  return peer?._ === 'chat' || peer?._ === 'chatForbidden';
}

function isChannel(peer) {
  return peer?._ === 'channel' || peer?._ === 'channelForbidden';
}

function isCommunity(peer) {
  return isCommunityUtil(peer);
}

function isMegagroup(peer) {
  return !!peer?.pFlags?.megagroup;
}

function isBroadcast(peer) {
  return !!peer?.pFlags?.broadcast;
}

function isBroadcastChannel(peer) {
  return isChannel(peer) && !isMegagroup(peer);
}

function isBroadcastGroup(peer) {
  return !!peer?.pFlags?.gigagroup;
}

function isBot(peer) {
  return peer?._ === 'user' && !!peer?.pFlags?.bot;
}

function isForum(peer) {
  return !!peer?.pFlags?.forum;
}

function isForumTabs(peer) {
  return !!peer?.pFlags?.forum_tabs;
}

function isMonoforum(peer) {
  return peer?._ === 'channel' && !!peer?.pFlags?.monoforum;
}

function isMonoforumDisabled(peer) {
  return !!peer?.pFlags?.monoforum_disabled;
}

function isAnyGroup(peer) {
  return !!peer &&
    !isBroadcastChannel(peer) &&
    peer._ !== 'user' &&
    peer._ !== 'userEmpty' &&
    peer._ !== 'chatEmpty' &&
    !isCommunityUtil(peer);
}

function isLikeGroup(peer) {
  return isAnyGroup(peer) || !!peer?.pFlags?.signature_profiles;
}

function isSelf(peer) {
  return !!peer?.pFlags?.self;
}

function isRegularUser(peer) {
  return isUser(peer) && !peer.pFlags?.bot && !peer.pFlags?.deleted && !peer.pFlags?.support;
}

function isContact(peer) {
  return !!peer?.pFlags?.contact;
}

function isDeleted(peer) {
  return !!peer?.pFlags?.deleted;
}

function isDeactivated(peer) {
  return !!peer?.pFlags?.deactivated;
}

function isCreator(peer) {
  return !!peer?.pFlags?.creator;
}

function isLeft(peer) {
  return !!peer?.pFlags?.left;
}

function isKicked(peer) {
  return !!peer?.pFlags?.kicked;
}

function isMin(peer) {
  return !!peer?.pFlags?.min;
}

function isPremium(peer) {
  return !!peer?.pFlags?.premium;
}

function isVerified(peer) {
  return !!peer?.pFlags?.verified;
}

function isScam(peer) {
  return !!peer?.pFlags?.scam;
}

function isFake(peer) {
  return !!peer?.pFlags?.fake;
}

function isSupport(peer) {
  return !!peer?.pFlags?.support;
}

function isRestricted(peer, canChangeSensitive) {
  return !!isPeerRestricted(peer, canChangeSensitive);
}

function isBlocked(fullPeer) {
  return !!fullPeer?.pFlags?.blocked;
}

function hasCallActive(peer) {
  return !!peer?.pFlags?.call_active;
}

function hasCallNotEmpty(peer) {
  return !!peer?.pFlags?.call_not_empty;
}

function isJoinToSend(peer) {
  return !!peer?.pFlags?.join_to_send;
}

function isJoinRequest(peer) {
  return !!peer?.pFlags?.join_request;
}

function isSlowmodeEnabled(peer) {
  return !!peer?.pFlags?.slowmode_enabled;
}

function hasSignatures(peer) {
  return !!peer?.pFlags?.signatures;
}

function hasSignatureProfiles(peer) {
  return !!peer?.pFlags?.signature_profiles;
}

function hasAutotranslation(peer) {
  return !!peer?.pFlags?.autotranslation;
}

function hasNoForwards(peer, fullPeer) {
  if(peer?._ === 'user') {
    return !!(fullPeer?.pFlags?.noforwards_my_enabled || fullPeer?.pFlags?.noforwards_peer_enabled);
  }
  const fp = fullPeer ?? peer;
  return !!(peer?.pFlags?.noforwards || fp?.pFlags?.noforwards_my_enabled || fp?.pFlags?.noforwards_peer_enabled);
}

function isPremiumRequired(peer, fullPeer, premium) {
  if(peer?._ !== 'user') return false;
  return !premium && !!(fullPeer?.pFlags?.contact_require_premium || peer.pFlags?.contact_require_premium);
}

function isBotAttachMenu(peer) {
  return !!peer?.pFlags?.bot_attach_menu;
}

function isBotCanEdit(peer) {
  return !!peer?.pFlags?.bot_can_edit;
}

function isBotCanManageEmojiStatus(peer) {
  return !!peer?.pFlags?.bot_can_manage_emoji_status;
}

function isBotForumView(peer) {
  return !!peer?.pFlags?.bot_forum_view;
}

function canManageBotforumTopics(peer) {
  return peer?._ === 'user' && !!peer?.pFlags?.bot_forum_can_manage_topics;
}

function isBotGuard(peer) {
  return !!peer?.pFlags?.bot_guard;
}

function isBotGuestChat(peer) {
  return !!peer?.pFlags?.bot_guestchat;
}

function isBotHasMainApp(peer) {
  return !!peer?.pFlags?.bot_has_main_app;
}

function isBotNoChats(peer) {
  return !!peer?.pFlags?.bot_nochats;
}

function isCollapsedInDialogs(peer) {
  return !!peer?.pFlags?.collapsed_in_dialogs;
}

function hasPhoneCallsAvailable(fullPeer) {
  return !!fullPeer?.pFlags?.phone_calls_available;
}

function hasPhoneCallsPrivate(fullPeer) {
  return !!fullPeer?.pFlags?.phone_calls_private;
}

function hasVideoCallsAvailable(fullPeer) {
  return !!fullPeer?.pFlags?.video_calls_available;
}

function isCallRequestsDisabled(fullPeer) {
  return !!fullPeer?.pFlags?.call_requests_disabled;
}

function isVoiceMessagesForbidden(fullPeer) {
  return !!fullPeer?.pFlags?.voice_messages_forbidden;
}

function isTranslationsDisabled(fullPeer) {
  return !!fullPeer?.pFlags?.translations_disabled;
}

function canViewParticipants(fullPeer) {
  return !!fullPeer?.pFlags?.can_view_participants;
}

function canViewStats(fullPeer) {
  return !!(fullPeer?.stats_dc && fullPeer?.pFlags?.can_view_stats);
}

function canSetLocation(fullPeer) {
  return !!fullPeer?.pFlags?.can_set_location;
}

function canSetStickers(fullPeer) {
  return !!fullPeer?.pFlags?.can_set_stickers;
}

function isPaidMediaAllowed(fullPeer) {
  return !!fullPeer?.pFlags?.paid_media_allowed;
}

function isPaidReactionsAvailable(fullPeer) {
  return !!fullPeer?.pFlags?.paid_reactions_available;
}

function hasHiddenPrehistory(fullPeer) {
  return !!fullPeer?.pFlags?.hidden_prehistory;
}

function hasStoriesPinnedAvailable(fullPeer) {
  return !!fullPeer?.pFlags?.stories_pinned_available;
}

function displayGiftsButton(fullPeer) {
  return !!fullPeer?.pFlags?.display_gifts_button;
}

function safeHasRights(peer, action, rights, isThread) {
  if(!peer || !peer.pFlags) return false;
  const permissions = rights?.kind === 'admin' ? toAdminRights(rights) : toRestrictions(rights);
  return !!hasRights(peer, toTelegramRight(action), permissions, isThread);
}

function canPinMessage(peer) {
  return peer?._ === 'user' || safeHasRights(peer, ChatRight.PIN_MESSAGES);
}

function canSend(peer, action = ChatRight.SEND_MESSAGES, options = {}) {
  if(isPeerRestricted(peer, options.canChangeSensitive)) return false;
  if(options.freezeAppealPeerId && options.peerId !== options.freezeAppealPeerId) return false;
  if(peer?._ === 'user') return !!canSendToUser(peer);
  if(options.topicClosed && !options.canManageTopic) return false;
  return safeHasRights(peer, action, undefined, options.isThread);
}

function canManageDirectMessages(peer, resolvePeer) {
  if(peer?._ !== 'channel') return false;
  let chat = peer;
  if(chat.pFlags?.monoforum && chat.linked_monoforum_id && resolvePeer) {
    chat = resolvePeer(chat.linked_monoforum_id.toPeerId(true)) || chat;
  }
  return !!chat.admin_rights?.pFlags?.manage_direct_messages;
}

function hasAdminRight(peer, right) {
  return !!peer?.admin_rights?.pFlags?.[toTelegramRight(right)];
}

function hasBannedRight(peer, right) {
  return !!peer?.banned_rights?.pFlags?.[toTelegramRight(right)];
}

function hasDefaultBannedRight(peer, right) {
  return !!peer?.default_banned_rights?.pFlags?.[toTelegramRight(right)];
}

function paidMessagesStars(peer, fullPeer) {
  const stars = fullPeer?.send_paid_messages_stars ?? peer?.send_paid_messages_stars;
  return stars ? +stars : undefined;
}

function statusKind(peerOrStatus) {
  const status = peerOrStatus?.status || peerOrStatus;
  if(!status) return PeerStatusKind.EMPTY;
  return STATUS_KIND_MAP[status._] || PeerStatusKind.EMPTY;
}

function statusSortKey(peerOrStatus) {
  const status = peerOrStatus?.status || peerOrStatus;
  if(!status) return 0;
  const expires = status._ === 'userStatusOnline' ?
    status.expires :
    (status._ === 'userStatusOffline' ? status.was_online : 0);
  if(expires) {
    return expires;
  }
  switch(status._) {
    case 'userStatusRecently':
      return 3;
    case 'userStatusLastWeek':
      return 2;
    case 'userStatusLastMonth':
      return 1;
  }
  return 0;
}

function emojiStatusKind(status) {
  if(!status) return EmojiStatusKind.EMPTY;
  return EMOJI_STATUS_KIND_MAP[status._] || EmojiStatusKind.UNKNOWN;
}

function emojiGroupKind(group) {
  if(!group) return EmojiGroupKind.UNKNOWN;
  return EMOJI_GROUP_KIND_MAP[group._] || EmojiGroupKind.UNKNOWN;
}

function businessScheduleKind(schedule) {
  if(!schedule) return BusinessScheduleKind.UNKNOWN;
  return BUSINESS_SCHEDULE_MAP[schedule._] || BusinessScheduleKind.UNKNOWN;
}

function isBusinessAwayOfflineOnly(away) {
  return !!away?.pFlags?.offline_only;
}

function isBusinessBotCanReply(settings) {
  return !!settings?.pFlags?.business_bot_can_reply;
}

function isBusinessBotPaused(settings) {
  return !!settings?.pFlags?.business_bot_paused;
}

function isBusinessRecipientsContacts(recipients) {
  return !!recipients?.pFlags?.contacts;
}

function isBusinessRecipientsNonContacts(recipients) {
  return !!recipients?.pFlags?.non_contacts;
}

function isBusinessRecipientsExistingChats(recipients) {
  return !!recipients?.pFlags?.existing_chats;
}

function isBusinessRecipientsNewChats(recipients) {
  return !!recipients?.pFlags?.new_chats;
}

function isBusinessRecipientsExcludeSelected(recipients) {
  return !!recipients?.pFlags?.exclude_selected;
}

function isUsernameActive(username) {
  return !!username?.pFlags?.active;
}

function isUsernameEditable(username) {
  return !!username?.pFlags?.editable;
}

function isSponsoredPeer(entity) {
  return entity?._ === 'sponsoredPeer';
}

function isAttachMenuBotInactive(bot) {
  return !!bot?.pFlags?.inactive;
}

function showInAttachMenu(bot) {
  return !!bot?.pFlags?.show_in_attach_menu;
}

function showInSideMenu(bot) {
  return !!bot?.pFlags?.show_in_side_menu;
}

function hasAttachMenuSettings(bot) {
  return !!bot?.pFlags?.has_settings;
}

function needsSideMenuDisclaimer(bot) {
  return !!bot?.pFlags?.side_menu_disclaimer_needed;
}

function isBoostMine(boost) {
  return !!boost?.pFlags?.my_boost;
}

function isBoostUnclaimed(boost) {
  return !!boost?.pFlags?.unclaimed;
}

const peerActionFlags = {
  [PeerActionKind.UNARCHIVE]: 'autoarchived',
  [PeerActionKind.BLOCK]: 'block_contact',
  [PeerActionKind.SHARE_PHONE]: 'share_contact',
  [PeerActionKind.ADD_CONTACT]: 'add_contact',
  [PeerActionKind.REPORT_SPAM]: 'report_spam'
};

function peerId(peerRef, myId) {
  if(peerRef?._ === 'inputPeerSelf' && myId !== undefined) {
    return myId;
  }
  return getPeerId(peerRef);
}

function id(peer) {
  return peer?.id;
}

function activeUsernames(peer) {
  return peer ? getPeerActiveUsernames(peer) : [];
}

function hasPhoto(peer) {
  return !!getPeerPhoto(peer);
}

function isPhotoSet(photo) {
  return !!photo && photo._ !== 'chatPhotoEmpty' && photo._ !== 'userProfilePhotoEmpty';
}

function isPhotoPersonal(photo) {
  return !!photo?.pFlags?.personal;
}

function hasPhotoVideo(photo) {
  return !!photo?.pFlags?.has_video;
}

function isChannelLocation(location) {
  return location?._ === 'channelLocation';
}

function statsKind(stats) {
  if(!stats) return StatsKind.UNKNOWN;
  return STATS_KIND_MAP[stats._] || StatsKind.UNKNOWN;
}

function isStatsValueAverage(value) {
  return !!value?.pFlags?.value_is_average;
}

function isSendAsPremiumRequired(sendAs) {
  return !!sendAs?.pFlags?.premium_required;
}

export default Object.freeze({
  kind,
  refKind,
  fullKind,
  isEmpty,
  isForbidden,
  isUser,
  isChat,
  isChannel,
  isCommunity,
  isMegagroup,
  isBroadcast,
  isBroadcastChannel,
  isBroadcastGroup,
  isBot,
  isForum,
  isForumTabs,
  isMonoforum,
  isMonoforumDisabled,
  isAnyGroup,
  isLikeGroup,
  isSelf,
  isRegularUser,
  isMutualContact: (peer) => !!peer?.pFlags?.mutual_contact,
  isContact,
  isDeleted,
  isDeactivated,
  isCreator,
  isLeft,
  isKicked,
  isMin,
  isPremium,
  isVerified,
  isScam,
  isFake,
  isSupport,
  isRestricted,
  isBlocked,
  hasCallActive,
  hasCallNotEmpty,
  isJoinToSend,
  isJoinRequest,
  isSlowmodeEnabled,
  hasSignatures,
  hasSignatureProfiles,
  hasAutotranslation,
  hasNoForwards,
  isPremiumRequired,
  isBotAttachMenu,
  isBotCanEdit,
  isBotCanManageEmojiStatus,
  isBotForumView,
  canManageBotforumTopics,
  isBotGuard,
  isBotGuestChat,
  isBotHasMainApp,
  isBotNoChats,
  isCollapsedInDialogs,
  hasPhoneCallsAvailable,
  hasPhoneCallsPrivate,
  hasVideoCallsAvailable,
  isCallRequestsDisabled,
  isVoiceMessagesForbidden,
  isTranslationsDisabled,
  canViewParticipants,
  canViewStats,
  canSetLocation,
  canSetStickers,
  isPaidMediaAllowed,
  isPaidReactionsAvailable,
  hasHiddenPrehistory,
  hasStoriesPinnedAvailable,
  displayGiftsButton,
  canPinMessage,
  canSend,
  canManageDirectMessages,
  hasAdminRight,
  hasBannedRight,
  hasDefaultBannedRight,
  hasRights: safeHasRights,
  paidMessagesStars,
  statusKind,
  statusSortKey,
  emojiStatusKind,
  emojiGroupKind,
  businessScheduleKind,
  isBusinessAwayOfflineOnly,
  isBusinessBotCanReply,
  isBusinessBotPaused,
  isBusinessRecipientsContacts,
  isBusinessRecipientsNonContacts,
  isBusinessRecipientsExistingChats,
  isBusinessRecipientsNewChats,
  isBusinessRecipientsExcludeSelected,
  isUsernameActive,
  isUsernameEditable,
  isSponsoredPeer,
  isAttachMenuBotInactive,
  showInAttachMenu,
  showInSideMenu,
  hasAttachMenuSettings,
  needsSideMenuDisclaimer,
  isBoostMine,
  isBoostUnclaimed,
  prepaidGiveaways: (status) => status?.prepaid_giveaways,
  peerId,
  id,
  activeUsernames,
  exportContact: (user) => ({
    id: user.id,
    firstName: user.first_name ?? '',
    lastName: user.last_name ?? '',
    username: user.username ?? user.usernames?.find((entry) => !entry.pFlags.disabled)?.username ?? '',
    phoneNumber: user.phone ?? ''
  }),
  hasPhoto,
  isPhotoSet,
  isPhotoPersonal,
  hasPhotoVideo,
  isChannelLocation,
  statsKind,
  isStatsValueAverage,
  isSendAsPremiumRequired,
  isNoForwardsPeerEnabled: (fullPeer) => !!fullPeer?.pFlags?.noforwards_peer_enabled,
  canClearHistory: (peer) => !!(peer && canClearHistoryUtil(peer)),
  canReportBot: (peerId, peer) => !!(peer && canReportBotUtil(peerId, peer)),
  addBotToChatAction: (peer, fullPeer) => (peer ? getAddBotToChatAction(peer, fullPeer) : undefined),
  groupStickerSet: (chatFull, isEmoji) => getGroupStickerSet(chatFull, isEmoji),
  participantsCount: (chatFull) => (chatFull ? getParticipantsCount(chatFull) : 1),
  avatarColor: (peer) => getPeerAvatarColorByPeer(peer),
  colorIndex: (peer) => getPeerColorIndexByPeer(peer),
  defaultColorIndex: (peer) => getPeerColorIndexById(peer.id),
  attachMenuPeerKind: (peerType) => (peerType && ATTACH_MENU_PEER_KIND_MAP[peerType._]) || AttachMenuPeerKind.UNKNOWN,
  colors: (peer) => getPeerColorsByPeer(peer),
  isColorCollectible: (color) => color?._ === 'peerColorCollectible',
  adminRightsKeys: (rights) => rights ? Object.keys(rights.flags) : [],
  canOpenBotAdminEditor,
  botAddToChatScope: (link, requestedRights) => getBotAddToChatScopeUtil(link, toAdminRights(requestedRights)),
  parseBotAdminRights: (value) => fromAdminRights(parseBotAdminRightsUtil(value)),
  canRemoveCommunityPeer: (community, peer) => !!(community && peer && canRemoveCommunityPeerUtil(community, peer)),
  botAdminRightsForChat: (options) => fromAdminRights(getBotAdminRightsForChat({
    ...options, requestedRights: toAdminRights(options.requestedRights)
  })),
  botExistingAdminRights: (chat, member) => fromAdminRights(getBotExistingAdminRights(chat, toMember(member))),
  hasBotAdminRights: (rights) => hasBotAdminRights(toAdminRights(rights)),
  mergeBotAdminRights: (...rights) => fromAdminRights(mergeBotAdminRights(...rights.map(toAdminRights))),
  areAllGiftsDisallowed: (userFull) => {
    const disallowed = userFull?.disallowed_gifts?.pFlags;
    return !!disallowed &&
      !!disallowed.disallow_unlimited_stargifts &&
      !!disallowed.disallow_limited_stargifts &&
      !!disallowed.disallow_unique_stargifts &&
      !!disallowed.disallow_premium_gifts &&
      !!disallowed.disallow_stargifts_from_channels;
  },
  linkedCommunityId: (peer) => getLinkedCommunityId(peer),
  communityLinkedPeerKind: (peer, linked, dialog) => (linked ? getCommunityLinkedPeerKind(peer, linked, dialog) : undefined),
  isCommunityRequestVisible: (request) => !!request?.pFlags?.visible,
  profileTabKind: (tab) => {
    switch(tab?._) {
      case 'profileTabPosts': return ProfileTabKind.POSTS;
      case 'profileTabGifts': return ProfileTabKind.GIFTS;
      case 'profileTabMedia': return ProfileTabKind.MEDIA;
      case 'profileTabFiles': return ProfileTabKind.FILES;
      case 'profileTabMusic': return ProfileTabKind.MUSIC;
      case 'profileTabVoice': return ProfileTabKind.VOICE;
      case 'profileTabLinks': return ProfileTabKind.LINKS;
      case 'profileTabGifs': return ProfileTabKind.GIFS;
      default: return ProfileTabKind.UNKNOWN;
    }
  },
  supportsAction: (settings, action) => !!settings?.pFlags?.[peerActionFlags[action]],
  hasRightsFlag: (rights, flag) => !!rights?.flags[flag],
  hasBusinessBotRight: (rights, flag) => {
    const tlFlag = flag && toTelegramBusinessBotRight(flag);
    return !!(rights?.pFlags && tlFlag && rights.pFlags[tlFlag]);
  },
  combineBannedRights,
  limitBotAdminRights: (chat, rights) => fromAdminRights(limitBotAdminRightsUtil(chat, toAdminRights(rights))),
  areParticipantsHidden: (chatFull) => !!chatFull?.pFlags?.participants_hidden,
  buildAdminRights: ({flags, visibleFlags, originalRights, preserveUnhandledRights}) => {
    const enabled = preserveUnhandledRights ? {...originalRights?.flags} : {};
    const visible = new Set(visibleFlags);
    for(const flag of visible) delete enabled[flag];
    for(const flag of flags) enabled[flag] = true;
    if(originalRights?.flags[ChatRight.MANAGE_LINKED_PEERS] && !visible.has(ChatRight.MANAGE_LINKED_PEERS)) {
      enabled[ChatRight.MANAGE_LINKED_PEERS] = true;
    }
    enabled[ChatRight.OTHER] = true;
    return {kind: 'admin', flags: enabled};
  },
  canDeleteChannel: (fullPeer) => !!fullPeer?.pFlags?.can_delete_channel,
  isUsernameDisabled: (username) => !!username?.pFlags?.disabled,
  supportsAttachMenuPeerType: (bot, type) => {
    const map = {
      bots: 'attachMenuPeerTypeBotPM',
      users: 'attachMenuPeerTypePM',
      groups: 'attachMenuPeerTypeChat',
      channels: 'attachMenuPeerTypeBroadcast'
    };
    const predicate = map[type];
    return !!predicate && !!bot?.peer_types?.some((pt) => pt?._ === predicate);
  },
  editableUsername: (peer) => (peer ? getPeerEditableUsername(peer) : undefined),
  createChannelLocation: ({latitude, longitude, address} = {}) => ({
    _: 'channelLocation',
    geo_point: {
      _: 'geoPoint',
      lat: latitude,
      long: longitude
    },
    address
  }),
  isAntispam: (chatFull) => !!chatFull?.pFlags?.antispam,
  isCommunityAdminCandidate: (peer) => !!isCommunityAdminCandidate(peer),
  createAbsStats: (current, approximate) => ({
    _: 'statsAbsValueAndPrev',
    current,
    previous: 0,
    approximate
  }),
  isCollectibleUsername: (peer, username) => !!(peer && isCollectibleUsername(peer, username)),
  photo: (peer) => (peer ? getPeerPhoto(peer) : undefined),
  isHidden: (peer) => !!peer?.pFlags?.hidden,
  communityAddMode: (community) => getCommunityAddMode(community?._ === 'community' ? community.default_banned_rights : undefined),
  isBoolFalse: (value) => value?._ === 'boolFalse',
  createBusinessBotRights: (flags) => ({
    _: 'businessBotRights',
    pFlags: flags ? mapRightFlagsToTelegram(flags, toTelegramBusinessBotRight) : {}
  }),
  specialKind: (peerId) => SPECIAL_PEER_KINDS.get(peerId),
  isReservedLinkName: (name) => T_ME_PREFIXES.has(name),
  title: (peer) => {
    if(!peer) return '';
    if(peer.title !== undefined && peer.title !== null) return String(peer.title);
    return [peer.first_name, peer.last_name].filter(Boolean).join(' ').trim();
  },
  firstName: (peer) => peer?.first_name || '',
  lastName: (peer) => peer?.last_name || '',
  isUnavailable: (peer) => !!peer && (isEmpty(peer) || peer._ === 'chatForbidden' || peer._ === 'channelForbidden' || isDeleted(peer)),
  contactSearchResults: (result) => result && {
    myResults: result.my_results,
    results: result.results
  },
  ...peerDetails
});
