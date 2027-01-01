import {wrapMessageEntities} from '@/backends/telegram/richText';
import generateMessageId from '@appManagers/utils/messageId/generateMessageId';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import isEphemeralMessageId from '@appManagers/utils/messageId/isEphemeralMessageId';
import {SearchFilterKind} from '@backend/model/input.js';
import {
  MessageActionKind,
  MessageKind,
  ReplyHeaderKind,
  ReportResultKind,
  TypingActionKind,
  UrlAuthResultKind
} from '@backend/model/kinds.js';
import entityModel from './entity';
import peerModel from './peer';
import hasRights from '@appManagers/utils/chats/hasRights';
import {FILTER_MAP, toTelegramSearchFilter} from './input/search.js';
import filterMessagesByInputFilter from '@appManagers/utils/messages/filterMessagesByInputFilter';
import canSaveMessageMedia from '@appManagers/utils/messages/canSaveMessageMedia';
import getFwdFromName from '@appManagers/utils/messages/getFwdFromName';
import {getHistoryStorageType} from '@/backends/shared/messages/historyKeys';
import getHistoryStorageKey from '@appManagers/utils/messages/getHistoryStorageKey';
import clearMessageId from '@appManagers/utils/messageId/clearMessageId';
import {isTempId as isTempMessageId} from '@appManagers/utils/messages/isTempId';
import canSeeMessageMedia from '@appManagers/utils/messages/canSeeMessageMedia';
import isForwardOfForward from '@appManagers/utils/messages/isForwardOfForward';
import isUnreadByReadCursor from '@/backends/shared/messages/isUnreadByReadCursor';
import getGroupedText from '@appManagers/utils/messages/getGroupedText';
import getMainGroupedMessage from '@appManagers/utils/messages/getMainGroupedMessage';
import getMediaDurationFromMessage from '@appManagers/utils/messages/getMediaDurationFromMessage';
import getMediaFromMessage from '@appManagers/utils/messages/getMediaFromMessage';
import getMessageSenderPeerIdOrName from '@appManagers/utils/messages/getMessageSenderPeerIdOrName';
import getMessageThreadId from '@appManagers/utils/messages/getMessageThreadId';
import getUniqueCustomEmojisFromMessage from '@appManagers/utils/messages/getUniqueCustomEmojisFromMessage';
import getUnreadReactions from '@appManagers/utils/messages/getUnreadReactions';
import isEphemeralMessage from '@appManagers/utils/messages/isEphemeralMessage';
import isLocalMessage from '@appManagers/utils/messages/isLocalMessage';
import isMentionUnread from '@appManagers/utils/messages/isMentionUnread';
import isMessageOutAlwaysRead from '@appManagers/utils/messages/isMessageOutAlwaysRead';
import isMessageRestricted, {isMessageSensitive} from '@appManagers/utils/messages/isMessageRestricted';
import isOwnMessage from '@appManagers/utils/messages/isOwnMessage';
import {historyStorageFactory} from '@/backends/shared/messages/createHistoryStorage';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {chatPeerId, EMPTY_LIST, refPeerId, userPeerId} from './values';

const REVERSE_FILTER_MAP = Object.freeze(
  Object.fromEntries(Object.entries(FILTER_MAP).map(([kind, tl]) => [tl, kind]))
);

const MESSAGE_KIND_MAP = Object.freeze({
  message: MessageKind.REGULAR,
  messageService: MessageKind.SERVICE,
  messageEmpty: MessageKind.EMPTY
});

const ACTION_KIND_MAP = Object.freeze({
  messageActionChatCreate: MessageActionKind.CHAT_CREATE,
  messageActionChatEditTitle: MessageActionKind.CHAT_EDIT_TITLE,
  messageActionChatEditPhoto: MessageActionKind.CHAT_EDIT_PHOTO,
  messageActionChatEditVideo: MessageActionKind.CHAT_EDIT_VIDEO,
  messageActionChatDeletePhoto: MessageActionKind.CHAT_DELETE_PHOTO,
  messageActionChatAddUser: MessageActionKind.CHAT_ADD_USER,
  messageActionChatAddUsers: MessageActionKind.CHAT_ADD_USERS,
  messageActionChatDeleteUser: MessageActionKind.CHAT_DELETE_USER,
  messageActionChatJoined: MessageActionKind.CHAT_JOINED,
  messageActionChatJoinedByLink: MessageActionKind.CHAT_JOINED_BY_LINK,
  messageActionChatJoinedByRequest: MessageActionKind.CHAT_JOINED_BY_REQUEST,
  messageActionChatLeave: MessageActionKind.CHAT_LEAVE,
  messageActionChatReturn: MessageActionKind.CHAT_RETURN,
  messageActionChatMigrateTo: MessageActionKind.CHAT_MIGRATE_TO,
  messageActionChannelCreate: MessageActionKind.CHANNEL_CREATE,
  messageActionChannelEditTitle: MessageActionKind.CHANNEL_EDIT_TITLE,
  messageActionChannelEditPhoto: MessageActionKind.CHANNEL_EDIT_PHOTO,
  messageActionChannelEditVideo: MessageActionKind.CHANNEL_EDIT_VIDEO,
  messageActionChannelDeletePhoto: MessageActionKind.CHANNEL_DELETE_PHOTO,
  messageActionChannelJoined: MessageActionKind.CHANNEL_JOINED,
  messageActionChannelMigrateFrom: MessageActionKind.CHANNEL_MIGRATE_FROM,
  messageActionChangeCommunity: MessageActionKind.CHANGE_COMMUNITY,
  messageActionChangeCreator: MessageActionKind.CHANGE_CREATOR,
  messageActionNewCreatorPending: MessageActionKind.NEW_CREATOR_PENDING,
  messageActionPinMessage: MessageActionKind.PIN_MESSAGE,
  messageActionPhoneCall: MessageActionKind.PHONE_CALL,
  messageActionGroupCall: MessageActionKind.GROUP_CALL,
  messageActionGroupCallScheduled: MessageActionKind.GROUP_CALL_SCHEDULED,
  messageActionInviteToGroupCall: MessageActionKind.INVITE_TO_GROUP_CALL,
  messageActionConferenceCall: MessageActionKind.CONFERENCE_CALL,
  messageActionContactSignUp: MessageActionKind.CONTACT_SIGN_UP,
  messageActionCustomAction: MessageActionKind.CUSTOM_ACTION,
  messageActionGameScore: MessageActionKind.GAME_SCORE,
  messageActionPaymentSent: MessageActionKind.PAYMENT_SENT,
  messageActionPaymentRefunded: MessageActionKind.PAYMENT_REFUNDED,
  messageActionPaidMessagesPrice: MessageActionKind.PAID_MESSAGES_PRICE,
  messageActionPaidMessagesRefunded: MessageActionKind.PAID_MESSAGES_REFUNDED,
  messageActionBotAllowed: MessageActionKind.BOT_ALLOWED,
  messageActionManagedBotCreated: MessageActionKind.MANAGED_BOT_CREATED,
  messageActionWebViewDataSent: MessageActionKind.WEB_VIEW_DATA_SENT,
  messageActionSetMessagesTTL: MessageActionKind.SET_MESSAGES_TTL,
  messageActionSetChatTheme: MessageActionKind.SET_CHAT_THEME,
  messageActionSetChatWallPaper: MessageActionKind.SET_CHAT_WALLPAPER,
  messageActionTopicCreate: MessageActionKind.TOPIC_CREATE,
  messageActionTopicEdit: MessageActionKind.TOPIC_EDIT,
  messageActionGiftPremium: MessageActionKind.GIFT_PREMIUM,
  messageActionGiftCode: MessageActionKind.GIFT_CODE,
  messageActionGiftStars: MessageActionKind.GIFT_STARS,
  messageActionGiftTon: MessageActionKind.GIFT_TON,
  messageActionStarGift: MessageActionKind.STAR_GIFT,
  messageActionStarGiftUnique: MessageActionKind.STAR_GIFT_UNIQUE,
  messageActionStarGiftPurchaseOffer: MessageActionKind.STAR_GIFT_PURCHASE_OFFER,
  messageActionStarGiftPurchaseOfferDeclined: MessageActionKind.STAR_GIFT_PURCHASE_OFFER_DECLINED,
  messageActionGiveawayLaunch: MessageActionKind.GIVEAWAY_LAUNCH,
  messageActionGiveawayResults: MessageActionKind.GIVEAWAY_RESULTS,
  messageActionPrizeStars: MessageActionKind.PRIZE_STARS,
  messageActionBoostApply: MessageActionKind.BOOST_APPLY,
  messageActionRequestedPeer: MessageActionKind.REQUESTED_PEER,
  messageActionSuggestProfilePhoto: MessageActionKind.SUGGEST_PROFILE_PHOTO,
  messageActionSuggestBirthday: MessageActionKind.SUGGEST_BIRTHDAY,
  messageActionSuggestedPostApproval: MessageActionKind.SUGGESTED_POST_APPROVAL,
  messageActionSuggestedPostSuccess: MessageActionKind.SUGGESTED_POST_SUCCESS,
  messageActionSuggestedPostRefund: MessageActionKind.SUGGESTED_POST_REFUND,
  messageActionNoForwardsRequest: MessageActionKind.NO_FORWARDS_REQUEST,
  messageActionNoForwardsToggle: MessageActionKind.NO_FORWARDS_TOGGLE,
  messageActionTodoCompletions: MessageActionKind.TODO_COMPLETIONS,
  messageActionTodoAppendTasks: MessageActionKind.TODO_APPEND_TASKS,
  messageActionPollAppendAnswer: MessageActionKind.POLL_APPEND_ANSWER,
  messageActionPollDeleteAnswer: MessageActionKind.POLL_DELETE_ANSWER,
  messageActionHistoryClear: MessageActionKind.HISTORY_CLEAR,
  messageActionDiscussionStarted: MessageActionKind.DISCUSSION_STARTED
});

const REPLY_HEADER_KIND_MAP = Object.freeze({
  messageReplyHeader: ReplyHeaderKind.MESSAGE,
  messageReplyStoryHeader: ReplyHeaderKind.STORY
});

const TYPING_ACTION_KIND_MAP = Object.freeze({
  sendMessageTypingAction: TypingActionKind.TYPING,
  sendMessageRecordAudioAction: TypingActionKind.RECORD_AUDIO,
  sendMessageRecordVideoAction: TypingActionKind.RECORD_VIDEO,
  sendMessageRecordRoundAction: TypingActionKind.RECORD_ROUND,
  sendMessageUploadPhotoAction: TypingActionKind.UPLOAD_PHOTO,
  sendMessageUploadVideoAction: TypingActionKind.UPLOAD_VIDEO,
  sendMessageUploadAudioAction: TypingActionKind.UPLOAD_AUDIO,
  sendMessageUploadDocumentAction: TypingActionKind.UPLOAD_DOCUMENT,
  sendMessageUploadRoundAction: TypingActionKind.UPLOAD_ROUND,
  sendMessageChooseStickerAction: TypingActionKind.CHOOSE_STICKER,
  sendMessageEmojiInteraction: TypingActionKind.EMOJI_INTERACTION,
  sendMessageEmojiInteractionSeen: TypingActionKind.EMOJI_INTERACTION_SEEN,
  sendMessageGamePlayAction: TypingActionKind.GAME_PLAY,
  sendMessageGeoLocationAction: TypingActionKind.GEO,
  sendMessageChooseContactAction: TypingActionKind.CHOOSE_CONTACT,
  speakingInGroupCallAction: TypingActionKind.SPEAKING,
  sendMessageHistoryImportAction: TypingActionKind.HISTORY_IMPORT,
  sendMessageCancelAction: TypingActionKind.CANCEL
});

const REPORT_RESULT_KIND_MAP = Object.freeze({
  reportResultReported: ReportResultKind.REPORTED,
  'channels.sponsoredMessageReportResultReported': ReportResultKind.REPORTED,
  reportResultAddComment: ReportResultKind.ADD_COMMENT,
  'channels.sponsoredMessageReportResultAdsHidden': ReportResultKind.ADS_HIDDEN,
  reportResultChooseOption: ReportResultKind.CHOOSE_OPTION
});

const URL_AUTH_RESULT_KIND_MAP = Object.freeze({
  urlAuthResultAccepted: UrlAuthResultKind.ACCEPTED,
  urlAuthResultRequest: UrlAuthResultKind.REQUEST,
  urlAuthResultDefault: UrlAuthResultKind.DEFAULT
});

function kind(message) {
  if(!message) return MessageKind.EMPTY;
  return MESSAGE_KIND_MAP[message._] || MessageKind.EMPTY;
}

function isEmpty(message) {
  return !message || message._ === 'messageEmpty';
}

function isService(message) {
  return message?._ === 'messageService';
}

function isRegular(message) {
  return message?._ === 'message';
}

function actionKind(actionOrMessage) {
  const action = actionOrMessage?.action || actionOrMessage;
  if(!action) return MessageActionKind.UNKNOWN;
  return ACTION_KIND_MAP[action._] || MessageActionKind.UNKNOWN;
}

const REPLY_HEADERS = new Set([
  'messageReplyHeader', 'messageReplyStoryHeader', 'inputReplyToMessage', 'inputReplyToStory', 'inputReplyToMonoForum'
]);

const resolveReplyHeader = (source) => (REPLY_HEADERS.has(source?._) ? source : source?.reply_to);

function replyHeaderKind(source) {
  const replyTo = resolveReplyHeader(source);
  if(!replyTo) return ReplyHeaderKind.NONE;
  return REPLY_HEADER_KIND_MAP[replyTo._] || ReplyHeaderKind.NONE;
}

function typingActionKind(action) {
  if(!action) return TypingActionKind.UNKNOWN;
  return TYPING_ACTION_KIND_MAP[action._] || TypingActionKind.UNKNOWN;
}

function forwardInfo(source) {
  const header = source?._ === 'messageFwdHeader' ? source : source?.fwd_from;
  return header && {
    fromPeerId: refPeerId(header.from_id),
    fromName: header.from_name,
    date: header.date,
    channelPostId: header.channel_post,
    postAuthor: header.post_author,
    savedPeerId: refPeerId(header.saved_from_peer),
    savedMessageId: header.saved_from_msg_id,
    savedSenderPeerId: refPeerId(header.saved_from_id),
    savedSenderName: header.saved_from_name,
    savedDate: header.saved_date
  };
}

function replyInfo(source) {
  const header = resolveReplyHeader(source);
  return header && {
    messageId: header.reply_to_msg_id,
    peerId: refPeerId(header.reply_to_peer_id),
    topId: header.reply_to_top_id ?? header.top_msg_id,
    monoforumPeerId: refPeerId(header.monoforum_peer_id),
    storyPeerId: refPeerId(header.peer),
    storyId: header.story_id,
    quoteText: header.quote_text,
    quoteEntities: header.quote_entities,
    quoteOffset: header.quote_offset,
    pollOption: header.poll_option,
    forwardInfo: forwardInfo(header.reply_from),
    media: header.reply_media,
    deleted: !!header.reply_to_msg_deleted
  };
}

function actionDetails(source) {
  const action = source?.action || source;
  return action && {
    title: action.title,
    message: action.message,
    userPeerId: userPeerId(action.user_id),
    userPeerIds: action.users?.map(userPeerId),
    chatPeerId: chatPeerId(action.chat_id ?? action.channel_id),
    communityPeerId: chatPeerId(action.community_id),
    botPeerId: userPeerId(action.bot_id),
    boostPeerId: refPeerId(action.boost_peer),
    senderPeerId: refPeerId(action.from_id),
    recipientPeerId: refPeerId(action.to_id),
    newCreatorPeerId: userPeerId(action.new_creator_id),
    topicIconColor: action.icon_color,
    topicIconEmojiId: action.icon_emoji_id,
    buttonId: action.button_id,
    scheduleDate: action.schedule_date,
    expiresAt: action.expires_at,
    subscriptionUntil: action.subscription_until_date,
    totalAmount: action.total_amount,
    currency: action.currency,
    cryptoAmount: action.crypto_amount,
    cryptoCurrency: action.crypto_currency,
    transactionId: action.transaction_id,
    winnersCount: action.winners_count,
    unclaimedCount: action.unclaimed_count,
    giveawayMessageId: action.giveaway_msg_id,
    upgradeMessageId: action.upgrade_msg_id,
    upgradeStars: action.upgrade_stars,
    convertStars: action.convert_stars,
    transferStars: action.transfer_stars,
    resaleAmount: action.resale_amount,
    canExportAt: action.can_export_at,
    canTransferAt: action.can_transfer_at,
    prepaidUpgradeHash: action.prepaid_upgrade_hash,
    rejectComment: action.reject_comment,
    previousValue: action.prev_value,
    newValue: action.new_value
  };
}

export default Object.freeze({
  kind,
  isEmpty,
  isService,
  isRegular,
  actionKind,
  replyHeaderKind,
  typingActionKind,
  isOutgoing: (msg) => !!msg?.pFlags?.is_outgoing,
  isOut: (msg) => !!msg?.pFlags?.out,
  isScheduled: (msg) => !!msg?.pFlags?.is_scheduled,
  isPinned: (msg) => !!msg?.pFlags?.pinned,
  isPost: (msg) => !!msg?.pFlags?.post,
  canForward: (msg, peer, fullPeer) => msg?._ === 'message' && !!peer && !isEphemeralMessage(msg) &&
    !msg.pFlags.noforwards && !msg.media?.ttl_seconds && !peerModel.hasNoForwards(peer, fullPeer),
  canDelete: (msg, peer) => {
    if(isEphemeralMessage(msg)) return true;
    if(!msg || (msg.pFlags.is_outgoing && !msg.error && !msg.offlineOutboxId)) return false;
    return msg.peerId.isUser() || !!msg.pFlags.out || peer?._ === 'chat' || hasRights(peer, 'delete_messages');
  },
  isUnread: (msg) => !!msg?.pFlags?.unread,
  isMediaUnread: (msg) => !!msg?.pFlags?.media_unread,
  isNoForwards: (msg) => !!msg?.pFlags?.noforwards,
  isEditHide: (msg) => !!msg?.pFlags?.edit_hide,
  isInvertMedia: (msg) => !!msg?.pFlags?.invert_media,
  isSponsored: (msg) => !!msg?.pFlags?.sponsored,
  isSponsoredRecommended: (msg) => !!msg?.pFlags?.recommended,
  showSponsoredPeerPhoto: (msg) => !!msg?.pFlags?.show_peer_photo,
  hasSponsoredMessages: (res) => !!res && res._ !== 'messages.sponsoredMessagesEmpty',
  isSearchQueryPaid: (flood) => !!flood && !flood.pFlags?.query_is_free,
  paidSearchLimit: (error) => {
    const match = /^FLOOD_WAIT_(\d+)_OR_STARS_(\d+)$/.exec(error?.type);
    if(match) return {waitSeconds: Number(match[1]), starsAmount: Number(match[2])};
  },
  searchPostsFloodDetails: (flood) => flood && {
    remains: flood.remains,
    totalDaily: flood.total_daily,
    waitTill: flood.wait_till,
    starsAmount: flood.stars_amount
  },
  isComposeTone: (entity) => entity?._ === 'aiComposeTone',
  isClientOnly: (msg) => !!msg?.pFlags?.local,
  isPending: (msg) => !!isLocalMessage(msg),
  isEphemeral: (msg) => !!isEphemeralMessage(msg),
  isOwn: (msg, myId) => !!isOwnMessage(msg, myId),
  isRestricted: (msg) => !!isMessageRestricted(msg),
  isSingle: (msg) => !!msg?.pFlags?.is_single,
  isCurrentlyTyping: (msg) => !!msg?.pFlags?.currentlyTyping,
  isFakeForSavedMusic: (msg) => !!msg?.pFlags?.fakeForSavedMusic,
  areReactionsPossible: (msg) => !!msg?.pFlags?.reactions_are_possible,
  canReport: (msg) => !!msg?.pFlags?.can_report,
  hasComments: (msgOrReplies) => !!(msgOrReplies?.replies?.pFlags?.comments || msgOrReplies?.pFlags?.comments),
  isForumTopicReply: (source) => !!resolveReplyHeader(source)?.pFlags?.forum_topic,
  isQuoteReply: (source) => !!resolveReplyHeader(source)?.pFlags?.quote,
  isSavedOutForward: (msg) => !!msg?.fwd_from?.pFlags?.saved_out,
  isSuggestedPostAccepted: (msg) => !!msg?.suggested_post?.pFlags?.accepted,
  isSuggestedPostRejected: (msg) => !!msg?.suggested_post?.pFlags?.rejected,
  isActionAccepted: (action) => !!action?.pFlags?.accepted,
  isActionDeclined: (action) => !!action?.pFlags?.declined,
  isActionRejected: (action) => !!action?.pFlags?.rejected,
  isActionExpired: (action) => !!action?.pFlags?.expired,
  isActiveConference: (action) => action?._ === 'messageActionConferenceCall' && !!action.pFlags?.active,
  isActionMissed: (action) => !!action?.pFlags?.missed,
  isActionVideo: (action) => !!action?.pFlags?.video,
  isActionAttachMenu: (action) => !!action?.pFlags?.attach_menu,
  isActionFromRequest: (action) => !!action?.pFlags?.from_request,
  isActionFromOffer: (action) => !!action?.pFlags?.from_offer,
  isActionForBoth: (action) => !!action?.pFlags?.for_both,
  isActionSame: (action) => !!action?.pFlags?.same,
  isActionStars: (action) => !!action?.pFlags?.stars,
  isActionUpgrade: (action) => !!action?.pFlags?.upgrade,
  isActionUpgraded: (action) => !!action?.pFlags?.upgraded,
  isActionUpgradeSeparate: (action) => !!action?.pFlags?.upgrade_separate,
  isActionPrepaidUpgrade: (action) => !!action?.pFlags?.prepaid_upgrade,
  isActionViaGiveaway: (action) => !!action?.pFlags?.via_giveaway,
  isActionRecurringInit: (action) => !!action?.pFlags?.recurring_init,
  isActionRecurringUsed: (action) => !!action?.pFlags?.recurring_used,
  isActionUnclaimed: (action) => !!action?.pFlags?.unclaimed,
  isActionBalanceTooLow: (action) => !!action?.pFlags?.balance_too_low,
  reportResultKind: (result) => (result && REPORT_RESULT_KIND_MAP[result._]) || ReportResultKind.UNKNOWN,
  isReportOptionOptional: (result) => !!result?.pFlags?.optional,
  urlAuthResultKind: (result) => (result && URL_AUTH_RESULT_KIND_MAP[result._]) || UrlAuthResultKind.UNKNOWN,
  loginMatch: (result) => result.match_codes?.length ? {
    codes: result.match_codes,
    first: !!result.pFlags.match_codes_first
  } : undefined,
  isUrlAuthRequestWriteAccess: (result) => !!result?.pFlags?.request_write_access,
  media: (msg, onlyInner, index) => getMediaFromMessage(msg, onlyInner, index),
  threadId: (msg, isForum) => (msg ? getMessageThreadId(msg, isForum) : undefined),
  fwdFromName: (source) => {
    const fwd = source?._ === 'messageFwdHeader' ? source : source?.fwd_from;
    return fwd ? getFwdFromName(fwd) : undefined;
  },
  peerId: (msg) => msg?.peerId,
  senderPeerId: (msg) => {
    if(!msg) return undefined;
    if(msg.fromId !== undefined) return msg.fromId;
    if(msg.from_id) return getPeerId(msg.from_id);
    return msg.peerId ?? (msg.peer_id ? getPeerId(msg.peer_id) : undefined);
  },
  unreadReactions: (msg) => (msg ? getUnreadReactions(msg) : undefined),
  serviceAction: (msg) => msg?.action,
  attachment: (msg) => msg?.media,
  date: (msg) => msg?.date,
  id: (msg) => msg?.mid,
  text: (msg) => msg?.message || '',
  contentDetails: (msg) => ({
    mid: msg.mid,
    date: msg.date,
    media: msg.media,
    document: msg.media?.document,
    previewUrl: msg.media?.webpage?.url,
    entities: msg.entities?.map((entity) => ({
      kind: entityModel.kind(entity), offset: entity.offset, length: entity.length, url: entity.url
    })) || EMPTY_LIST
  }),
  isMentionUnread: (msg) => !!(msg && isMentionUnread(msg)),
  mediaDuration: (msg) => (msg ? getMediaDurationFromMessage(msg) : undefined),
  isOutAlwaysRead: (peer, msg, myId) => !!(msg && isMessageOutAlwaysRead(peer, msg, myId)),
  isSensitive: (msg) => !!(msg && isMessageSensitive(msg)),
  isEmptySearchFilter: (filter) => !filter || filter._ === 'inputMessagesFilterEmpty',
  canSaveMedia: (msg, noForwards) => !!canSaveMessageMedia(msg && !msg.pFlags ? {...msg, pFlags: {}} : msg, noForwards),
  senderPeerIdOrName: (msg) => (msg ? getMessageSenderPeerIdOrName(msg) : undefined),
  searchFilterKind: (filter) => (filter && Object.hasOwn(REVERSE_FILTER_MAP, filter._) ? REVERSE_FILTER_MAP[filter._] : SearchFilterKind.UNKNOWN),
  searchFilterType: (filter) => filter?._ || 'inputMessagesFilterEmpty',
  filterMessages: (messages, kind) => filterMessagesByInputFilter({
    inputFilter: toTelegramSearchFilter(kind),
    messages,
    limit: messages.length
  }),
  isComposeToneCreator: (tone) => !!tone?.pFlags?.creator,
  buildLocal: ({
    service = false,
    id,
    mid,
    peerEntity,
    peerId,
    fromId,
    avatarPhoto,
    date = 0,
    text,
    sponsored = false,
    sponsoredMessage,
    fromUserId,
    fakeForSavedMusic = false,
    mediaDocument,
    mediaPhoto
  }) => {
    let resolvedPeer;
    if(peerId !== undefined) {
      if(peerId > 0) {
        resolvedPeer = {_: 'peerUser', user_id: Number(peerId)};
      } else if(peerEntity?._ === 'chat' || peerEntity?._ === 'chatForbidden') {
        resolvedPeer = {_: 'peerChat', chat_id: Math.abs(Number(peerId))};
      } else if(peerEntity?._ === 'channel' || peerEntity?._ === 'channelForbidden') {
        resolvedPeer = {_: 'peerChannel', channel_id: Math.abs(Number(peerId))};
      } else {
        throw new Error(`message.buildLocal: peerEntity is required for non-user peerId (${peerId})`);
      }
    }
    const message = {
      _: service ? 'messageService' : 'message',
      date,
      id,
      mid,
      peer_id: resolvedPeer,
      pFlags: {
        local: true
      }
    };
    if(peerId !== undefined) {
      message.peerId = peerId;
    }
    message.fromId = fromId ?? fromUserId ?? peerId;
    if(avatarPhoto) {
      message.action = {_: 'messageActionChannelEditPhoto', photo: avatarPhoto};
      message.id = message.mid = Number.MAX_SAFE_INTEGER;
      message.date = avatarPhoto.date;
    }
    if(fakeForSavedMusic) {
      message.pFlags.fakeForSavedMusic = true;
    }
    if(!service) {
      if(text) Object.assign(message, wrapMessageEntities(text));
      else message.message = '';
    }
    if(sponsored) {
      message.from_id = {_: 'peerUser', user_id: fromUserId};
      message.pFlags.sponsored = true;
      message.pFlags.invert_media = true;
      message.sponsoredMessage = sponsoredMessage;
      const sponsoredMedia = sponsoredMessage?.media;
      const localWebPage = {
        _: 'webPage',
        id: mid,
        pFlags: {
          has_large_media: !!sponsoredMedia || undefined
        },
        url: '',
        display_url: '',
        hash: 0,
        description: sponsoredMessage?.message,
        entities: sponsoredMessage?.entities,
        document: sponsoredMedia?.document,
        photo: sponsoredMedia?.photo
      };
      message.media = {
        _: 'messageMediaWebPage',
        pFlags: {
          force_large_media: !!sponsoredMedia || undefined
        },
        webpage: localWebPage
      };
    } else {
      if(mediaDocument) {
        message.media = {_: 'messageMediaDocument', document: mediaDocument, pFlags: {}};
      }
      if(mediaPhoto) {
        message.media = {_: 'messageMediaPhoto', photo: mediaPhoto, pFlags: {}};
      }
    }
    return message;
  },
  createHistoryStorage: historyStorageFactory(getHistoryStorageKey),
  mainGrouped: (messages) => (messages?.length ? getMainGroupedMessage(messages) : undefined),
  groupedText: (messages) => (messages?.length ? getGroupedText(messages) : undefined),
  uniqueCustomEmojis: (msg) => (msg ? getUniqueCustomEmojisFromMessage(msg) : []),
  serverId: getServerMessageId,
  isEphemeralId: isEphemeralMessageId,
  isEphemeralReplyTarget: (replyTo) => replyTo?._ === 'inputReplyToEphemeralMessage',
  isForwardOfForward: (msg) => !!(msg && isForwardOfForward(msg)),
  isForwarded: (msg) => !!msg?.fwd_from,
  isForwardFromSenderChannel: (msg) => Boolean(msg && msg.from_id?._ === 'peerChannel' && msg.fromId === msg.fwdFromId),
  isUnreadByReadCursor: (readMaxId, mid) => !!isUnreadByReadCursor(readMaxId, mid),
  canSeeMedia: (msg) => !!(msg && canSeeMessageMedia(msg)),
  buildCallMedia: (action) => ({_: 'messageMediaCall', action}),
  buildDocumentMedia: (document) => ({_: 'messageMediaDocument', document, pFlags: {}}),
  buildWebPagePreview: (message, media) => {
    const url = media?.webpage?._ === 'webPage' ? media.webpage.url : '';
    const urlEntity = {
      _: 'messageEntityUrl',
      offset: 0,
      length: url.length
    };
    return Object.assign({}, message, {
      pFlags: {
        out: message?.pFlags?.out,
        is_outgoing: message?.pFlags?.is_outgoing
      },
      message: url,
      entities: [urlEntity],
      media,
      grouped_id: undefined,
      reply_markup: undefined,
      reply_to: undefined,
      replies: undefined,
      reactions: undefined,
      fwd_from: undefined,
      fwdFromId: undefined,
      via_bot_id: undefined,
      viaBotId: undefined,
      post_author: undefined,
      factcheck: undefined,
      suggested_post: undefined,
      rich_message: undefined,
      sponsoredMessage: undefined,
      totalEntities: [urlEntity]
    });
  },
  createReplyMediaStub: (media) => ({
    _: 'message',
    pFlags: {},
    id: 0,
    date: 0,
    message: '',
    peer_id: undefined,
    media
  }),
  isMessagesNotModified: (result) => result?._ === 'messages.messagesNotModified',
  isMessagesComplete: (result) => result?._ === 'messages.messages',
  createRange: (minId, maxId) => ({_: 'messageRange', min_id: minId, max_id: maxId}),
  cloneWithClosedPoll: (msg) => {
    const cloned = msg?._ === 'message' ? structuredClone(msg) : msg;
    if(cloned?.media?._ === 'messageMediaPoll') {
      cloned.media.poll.pFlags ||= {};
      cloned.media.poll.pFlags.closed = true;
    }
    return cloned;
  },
  serviceActionLabel: (msg) => msg?.action?._?.replace(/^messageAction/, '') || 'Service message',
  clearId: (messageId, toServer) => clearMessageId(messageId, toServer),
  isTempId: (id) => !!isTempMessageId(id),
  pendingId: (msg) => msg?.random_id,
  historyStorageKey: (options) => getHistoryStorageKey(options),
  linkTargetId: (peer, id) => generateMessageId(id, peer._ === 'channel' && peer.id),
  historyStorageType: (options) => getHistoryStorageType(options),
  actionDetails,
  typingActionDetails: (action) => action && {
    messageId: action.msg_id,
    emoticon: action.emoticon,
    interactionData: action.interaction?.data
  },
  forwardInfo,
  replyInfo,
  groupedId: (msg) => msg?.grouped_id,
  editDate: (msg) => msg?.edit_date,
  postAuthor: (msg) => msg?.post_author,
  savedPeerId: (msg) => refPeerId(msg?.saved_peer_id),
  replyMarkup: (msg) => msg?.reply_markup,
  suggestedPost: (msg) => msg?.suggested_post && {
    price: msg.suggested_post.price,
    scheduleDate: msg.suggested_post.schedule_date,
    accepted: !!msg.suggested_post.pFlags?.accepted,
    rejected: !!msg.suggested_post.pFlags?.rejected
  },
  scheduleRepeatPeriod: (msg) => msg?.schedule_repeat_period,
  richDocument: (msg) => msg?.rich_message,
  restrictionReasons: (msg) => msg?.restriction_reason || EMPTY_LIST,
  autoDeletePeriod: (msg) => msg?.ttl_period,
  paidStars: (msg) => msg?.paid_message_stars,
  summaryLanguage: (msg) => msg?.summary_from_language,
  viaBusinessBotPeerId: (msg) => userPeerId(msg?.via_business_bot_id),
  isViaGuestChat: (msg) => !!msg?.guestchat_via_from,
  guestChatViaPeerId: (msg) => refPeerId(msg?.guestchat_via_from),
  senderBoosts: (msg) => msg?.from_boosts_applied,
  repliesInfo: (source) => {
    const replies = source?._ === 'messageReplies' ? source : source?.replies;
    return replies && {
      recentPeerIds: (replies.recent_repliers || EMPTY_LIST).map(refPeerId),
      readMaxId: replies.read_max_id,
      maxId: replies.max_id,
      discussionPeerId: chatPeerId(replies.channel_id)
    };
  },
  sponsoredDetails: (sponsored) => sponsored && {
    id: sponsored.random_id,
    sponsorInfo: sponsored.sponsor_info,
    additionalInfo: sponsored.additional_info,
    buttonText: sponsored.button_text
  },
  sponsoredInterval: (sponsoredMessages) => sponsoredMessages?.posts_between,
  effectDetails: (effect) => effect && {
    stickerDocId: effect.effect_sticker_id,
    animationDocId: effect.effect_animation_id,
    staticIconDocId: effect.static_icon_id
  },
  composeToneDetails: (tone) => tone && {
    authorPeerId: userPeerId(tone.author_id),
    emojiId: tone.emoji_id,
    installsCount: tone.installs_count,
    exampleEnglish: tone.example_english
  }
});
