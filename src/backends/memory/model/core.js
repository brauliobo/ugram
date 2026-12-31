import {
  DialogKind,
  DocumentKind,
  EntityKind,
  ExtendedMediaKind,
  FileLocationKind,
  FolderKind,
  MediaKind,
  MessageActionKind,
  MessageKind,
  PeerFullKind,
  PeerKind,
  PeerRefKind,
  PeerStatusKind,
  PhotoSizeKind,
  ReplyHeaderKind,
  RichBlockKind,
  RichListItemKind,
  RichTextKind,
  TypingActionKind,
  WebPageAttributeKind,
  WebPageKind
} from '@backend/model/kinds.js';
import {MEMORY_ENTITY_TYPES, deepFreeze, makeMemoryFormatRun} from '../entities';

const AVATAR_COLOR_NAMES = Object.freeze(['red', 'orange', 'violet', 'green', 'cyan', 'blue', 'pink']);
const AVATAR_COLOR_HEX = Object.freeze([
  ['#CC5049'],
  ['#D67722'],
  ['#955CDB'],
  ['#40A920'],
  ['#309EBA'],
  ['#368AD1'],
  ['#C7508B']
]);

function freezeDomain(impl) {
  return Object.freeze(impl);
}

const ACTION_KIND_MAP = Object.freeze({
  chatCreate: MessageActionKind.CHAT_CREATE,
  chatEditTitle: MessageActionKind.CHAT_EDIT_TITLE,
  chatAddUser: MessageActionKind.CHAT_ADD_USER,
  chatDeleteUser: MessageActionKind.CHAT_DELETE_USER,
  pinMessage: MessageActionKind.PIN_MESSAGE,
  channelCreate: MessageActionKind.CHANNEL_CREATE
});

const STATUS_KIND_MAP = Object.freeze({
  online: PeerStatusKind.ONLINE,
  offline: PeerStatusKind.OFFLINE,
  recently: PeerStatusKind.RECENTLY,
  lastWeek: PeerStatusKind.LAST_WEEK,
  lastMonth: PeerStatusKind.LAST_MONTH
});

function peerKind(peer) {
  if(!peer) return PeerKind.EMPTY;
  switch(peer.entityType) {
    case MEMORY_ENTITY_TYPES.USER:
      return PeerKind.USER;
    case MEMORY_ENTITY_TYPES.GROUP:
      return PeerKind.GROUP;
    case MEMORY_ENTITY_TYPES.CHANNEL:
      return PeerKind.CHANNEL;
    default:
      return PeerKind.EMPTY;
  }
}

function peerRefKind(ref) {
  if(!ref || ref.entityType !== MEMORY_ENTITY_TYPES.PEER_REF) return PeerRefKind.EMPTY;
  switch(ref.refKind) {
    case 'user': return PeerRefKind.USER;
    case 'chat': return PeerRefKind.CHAT;
    case 'channel': return PeerRefKind.CHANNEL;
    default: return PeerRefKind.EMPTY;
  }
}

function peerFullKind(full) {
  if(!full) return PeerFullKind.EMPTY;
  if(full.entityType === MEMORY_ENTITY_TYPES.USER_FULL) return PeerFullKind.USER;
  if(full.entityType === MEMORY_ENTITY_TYPES.CHAT_FULL) return PeerFullKind.CHAT;
  return PeerFullKind.EMPTY;
}

function resolvePeerId(refOrId) {
  if(typeof refOrId === 'number') return refOrId;
  if(!refOrId || typeof refOrId !== 'object') return 0;
  if(refOrId.entityType === MEMORY_ENTITY_TYPES.PEER_REF) {
    if(refOrId.refKind === 'user') return refOrId.targetId;
    if(refOrId.refKind === 'chat' || refOrId.refKind === 'channel') return -Math.abs(refOrId.targetId);
    return 0;
  }
  if(refOrId.entityType === MEMORY_ENTITY_TYPES.USER) return refOrId.id;
  if(refOrId.entityType === MEMORY_ENTITY_TYPES.GROUP || refOrId.entityType === MEMORY_ENTITY_TYPES.CHANNEL) {
    return -Math.abs(refOrId.id);
  }
  return 0;
}

export const memoryPeerModel = freezeDomain({
  kind: peerKind,
  refKind: peerRefKind,
  fullKind: peerFullKind,
  isEmpty: (peer) => peerKind(peer) === PeerKind.EMPTY,
  isEmptyUser: (peer) => !peer || peer.entityType === MEMORY_ENTITY_TYPES.EMPTY_PEER,
  isEmptyChat: (peer) => !peer || peer.entityType === MEMORY_ENTITY_TYPES.EMPTY_PEER,
  isForbidden: () => false,
  isForbiddenChat: () => false,
  isUser: (peer) => peer?.entityType === MEMORY_ENTITY_TYPES.USER,
  isChat: (peer) => peer?.entityType === MEMORY_ENTITY_TYPES.GROUP,
  isChannel: (peer) => peer?.entityType === MEMORY_ENTITY_TYPES.CHANNEL,
  isCommunity: () => false,
  isMegagroup: (peer) => Boolean(peer?.flags?.megagroup),
  isBroadcast: (peer) => peer?.entityType === MEMORY_ENTITY_TYPES.CHANNEL && !peer?.flags?.megagroup,
  isBroadcastGroup: () => false,
  isBot: (peer) => peer?.entityType === MEMORY_ENTITY_TYPES.USER && Boolean(peer?.flags?.bot),
  isForum: (peer) => Boolean(peer?.flags?.forum),
  isForumTabs: () => false,
  isMonoforum: () => false,
  isMonoforumDisabled: () => false,
  isAnyGroup: (peer) => peer?.entityType === MEMORY_ENTITY_TYPES.GROUP || Boolean(peer?.flags?.megagroup),
  isLikeGroup: (peer) => peer?.entityType === MEMORY_ENTITY_TYPES.GROUP || Boolean(peer?.flags?.megagroup),
  isSelf: (peer) => Boolean(peer?.flags?.self),
  isContact: (peer) => Boolean(peer?.flags?.contact),
  isDeleted: (peer) => Boolean(peer?.flags?.deleted),
  isDeactivated: (peer) => Boolean(peer?.flags?.deactivated),
  isCreator: (peer) => Boolean(peer?.flags?.creator),
  isLeft: (peer) => Boolean(peer?.flags?.left),
  isKicked: (peer) => Boolean(peer?.flags?.kicked),
  isMin: () => false,
  isPremium: (peer) => Boolean(peer?.flags?.premium),
  isVerified: (peer) => Boolean(peer?.flags?.verified),
  isScam: (peer) => Boolean(peer?.flags?.scam),
  isFake: (peer) => Boolean(peer?.flags?.fake),
  isSupport: (peer) => Boolean(peer?.flags?.support),
  isRestricted: (peer) => Boolean(peer?.flags?.restricted),
  isBlocked: (full) => Boolean(full?.flags?.blocked),
  hasCallActive: () => false,
  hasCallNotEmpty: () => false,
  isJoinToSend: () => false,
  isJoinRequest: () => false,
  isSlowmodeEnabled: () => false,
  hasSignatures: () => false,
  hasSignatureProfiles: () => false,
  hasAutotranslation: () => false,
  hasNoForwards: (peer) => Boolean(peer?.flags?.noForwards),
  isPremiumRequired: () => false,
  isBotAttachMenu: () => false,
  isBotCanEdit: () => false,
  isBotCanManageEmojiStatus: () => false,
  isBotForumView: () => false,
  isBotGuard: () => false,
  isBotGuestChat: () => false,
  isBotHasMainApp: () => false,
  isBotNoChats: () => false,
  isCollapsedInDialogs: () => false,
  hasPhoneCallsAvailable: () => false,
  hasPhoneCallsPrivate: () => false,
  hasVideoCallsAvailable: () => false,
  isCallRequestsDisabled: () => false,
  isVoiceMessagesForbidden: () => false,
  isTranslationsDisabled: (full) => Boolean(full?.flags?.translationsDisabled),
  canViewParticipants: (full) => Boolean(full?.flags?.canViewParticipants),
  canViewStats: () => false,
  canSetLocation: () => false,
  canSetStickers: () => false,
  isPaidMediaAllowed: () => false,
  isPaidReactionsAvailable: () => false,
  hasHiddenPrehistory: () => false,
  hasStoriesPinnedAvailable: () => false,
  displayGiftsButton: () => false,
  canPinMessage: (peer) => peer?.entityType === MEMORY_ENTITY_TYPES.USER || Boolean(peer?.flags?.creator),
  canSend: (peer) => Boolean(peer && !peer.flags?.left && !peer.flags?.kicked && !peer.flags?.deactivated),
  canManageDirectMessages: () => false,
  hasAdminRight: (peer) => Boolean(peer?.flags?.creator),
  hasBannedRight: () => false,
  hasDefaultBannedRight: () => false,
  hasRights: (peer) => Boolean(peer?.flags?.creator),
  paidMessagesStars: () => undefined,
  statusKind: (peerOrStatus) => {
    const raw = typeof peerOrStatus === 'string' ? peerOrStatus : peerOrStatus?.status;
    return STATUS_KIND_MAP[raw] || PeerStatusKind.EMPTY;
  },
  peerId: resolvePeerId,
  id: (peer) => peer?.id,
  activeUsernames: (peer) => (peer?.handle ? [peer.handle] : []),
  hasPhoto: (peer) => Boolean(peer?.avatar),
  isPhotoEmpty: (photo) => !photo || !photo.url,
  isUserProfilePhoto: (photo) => Boolean(photo && photo.url),
  isPhotoPersonal: () => false,
  hasPhotoVideo: () => false,
  avatarColor: (peer) => {
    if(!peer) return undefined;
    const idx = Math.abs(Number(peer.colorIndex ?? peer.id) || 0) % AVATAR_COLOR_NAMES.length;
    return AVATAR_COLOR_NAMES[idx];
  },
  defaultColorIndex: (peer) => Math.abs(Number(peer.id) || 0) % AVATAR_COLOR_NAMES.length,
  colors: (peer) => {
    if(!peer) return [];
    const idx = Math.abs(Number(peer.colorIndex ?? peer.id) || 0) % AVATAR_COLOR_HEX.length;
    return AVATAR_COLOR_HEX[idx];
  },
  title: (peer) => {
    if(!peer) return '';
    if(peer.entityType === MEMORY_ENTITY_TYPES.USER) {
      return [peer.firstName, peer.lastName].filter(Boolean).join(' ').trim();
    }
    return peer.title || '';
  },
  firstName: (peer) => peer?.firstName || '',
  lastName: (peer) => peer?.lastName || '',
  photo: (peer) => peer?.avatar || undefined
});

function messageKind(msg) {
  if(!msg) return MessageKind.EMPTY;
  if(msg.entityType === MEMORY_ENTITY_TYPES.MESSAGE) return MessageKind.REGULAR;
  if(msg.entityType === MEMORY_ENTITY_TYPES.SERVICE_MESSAGE) return MessageKind.SERVICE;
  return MessageKind.EMPTY;
}

export const memoryMessageModel = freezeDomain({
  kind: messageKind,
  isEmpty: (msg) => messageKind(msg) === MessageKind.EMPTY,
  isService: (msg) => msg?.entityType === MEMORY_ENTITY_TYPES.SERVICE_MESSAGE,
  isRegular: (msg) => msg?.entityType === MEMORY_ENTITY_TYPES.MESSAGE,
  actionKind: (action) => (action && ACTION_KIND_MAP[action.actionType]) || MessageActionKind.UNKNOWN,
  replyHeaderKind: () => ReplyHeaderKind.NONE,
  typingActionKind: (action) => (action?.actionKind === 'typing' ? TypingActionKind.TYPING : TypingActionKind.UNKNOWN),
  isOutgoing: (msg) => Boolean(msg?.flags?.outgoing),
  isOut: (msg) => Boolean(msg?.flags?.outgoing),
  isScheduled: (msg) => Boolean(msg?.flags?.scheduled),
  isPinned: (msg) => Boolean(msg?.flags?.pinned),
  isPost: (msg) => Boolean(msg?.flags?.post),
  isUnread: (msg) => Boolean(msg?.flags?.unread),
  isMediaUnread: () => false,
  isNoForwards: (msg) => Boolean(msg?.flags?.noForwards),
  isEditHide: () => false,
  isInvertMedia: () => false,
  isSponsored: () => false,
  isSponsoredRecommended: () => false,
  showSponsoredPeerPhoto: () => false,
  isSponsoredMessagesEmpty: () => true,
  isSearchQueryFree: () => true,
  isComposeTone: () => false,
  isClientOnly: (msg) => Boolean(msg?.flags?.local),
  isPending: (msg) => Boolean(msg?.flags?.pending || msg?.flags?.isOutgoing || msg?.flags?.currentlyTyping),
  isEphemeral: () => false,
  isOwn: (msg) => Boolean(msg?.flags?.outgoing),
  isRestricted: () => false,
  isSingle: () => true,
  isCurrentlyTyping: () => false,
  isFakeForSavedMusic: () => false,
  areReactionsPossible: () => false,
  canReport: () => false,
  hasComments: () => false,
  isForumTopicReply: () => false,
  isQuoteReply: () => false,
  isSavedOutForward: () => false,
  isSuggestedPostAccepted: () => false,
  isSuggestedPostRejected: () => false,
  media: (msg) => msg?.attachment?.asset || undefined,
  threadId: () => undefined,
  fwdFromName: () => undefined,
  senderPeerId: (msg) => msg?.senderId ?? msg?.peerId
});

export const memoryMediaModel = freezeDomain({
  kind: (media) => {
    if(!media) return MediaKind.EMPTY;
    if(media.entityType === MEMORY_ENTITY_TYPES.MEDIA_ENVELOPE) {
      if(media.mediaKind === 'photo') return MediaKind.PHOTO;
      if(media.mediaKind === 'empty') return MediaKind.EMPTY;
      return MediaKind.UNSUPPORTED;
    }
    return MediaKind.UNSUPPORTED;
  },
  isEmpty: (media) => !media || media.mediaKind === 'empty',
  isUnsupported: (media) => Boolean(media && media.entityType === MEMORY_ENTITY_TYPES.MEDIA_ENVELOPE && media.mediaKind !== 'photo' && media.mediaKind !== 'empty'),
  documentKind: () => DocumentKind.EMPTY,
  webPageKind: () => WebPageKind.EMPTY,
  webPageAttributeKind: () => WebPageAttributeKind.UNKNOWN,
  photoSizeKind: () => PhotoSizeKind.EMPTY,
  fileLocationKind: () => FileLocationKind.UNKNOWN,
  extendedMediaKind: () => ExtendedMediaKind.NONE,
  isSpoiler: (media) => Boolean(media?.entityType === MEMORY_ENTITY_TYPES.MEDIA_ENVELOPE && media?.flags?.spoiler),
  isSafe: () => true,
  isVoice: () => false,
  isRound: () => false,
  isAnimated: () => false,
  isSticker: () => false,
  isVideo: () => false,
  isAudio: () => false,
  isCustomEmoji: () => false,
  isViaMention: () => false,
  isForceLargeMedia: () => false,
  isForceSmallMedia: () => false,
  hasLargeMedia: () => false,
  hasVideo: () => false,
  isGeoEmpty: () => true,
  isStickerSetEmojis: () => false,
  isStickerTextColor: () => false,
  isStickerThumbConverted: () => false,
  isTodoOthersCanAppend: () => false,
  isTodoOthersCanComplete: () => false,
  isGiveawayOnlyNewSubscribers: () => false,
  isGiveawayParticipating: () => false,
  isGiveawayRefunded: () => false,
  isGiveawayWinner: () => false,
  isLocationBig: () => false,
  isPhoto: (media) => media?.entityType === MEMORY_ENTITY_TYPES.PHOTO,
  isDocument: () => false,
  isGame: () => false,
  isWebPage: () => false,
  previewLabel: (media) => (media?.entityType === MEMORY_ENTITY_TYPES.MEDIA_ENVELOPE && media.mediaKind === 'photo' ? 'Photo' : ''),
  fileName: () => undefined,
  duration: () => undefined,
  dimensions: (media) => (media?.entityType === MEMORY_ENTITY_TYPES.PHOTO && media?.width && media?.height ? {w: media.width, h: media.height} : undefined)
});

export const memoryDialogModel = freezeDomain({
  kind: (dialog) => (dialog?.entityType === MEMORY_ENTITY_TYPES.DIALOG ? DialogKind.DIALOG : DialogKind.EMPTY),
  folderKind: () => FolderKind.DEFAULT,
  isDialog: (dialog) => dialog?.entityType === MEMORY_ENTITY_TYPES.DIALOG,
  isForumTopic: () => false,
  isForumTopicDeleted: () => false,
  isSavedDialog: () => false,
  isMonoforumDialog: () => false,
  isPinned: (dialog) => Boolean(dialog?.flags?.pinned),
  isUnreadMark: (dialog) => Boolean(dialog?.flags?.unreadMark),
  isHidden: (dialog) => Boolean(dialog?.flags?.hidden),
  isViewForumAsMessages: () => false,
  hasNoPaidMessagesException: () => false,
  isDraft: (draft) => Boolean(draft && draft.text),
  isDraftNoWebpage: () => false,
  isFolderTitleNoAnimate: () => false,
  hasFolderMyInvites: () => false,
  isChatlistUpdates: () => false
});

const EMPTY_DATE_FLAGS = Object.freeze({});

export const memoryEntityModel = freezeDomain({
  kind: (entity) => (entity && entity.runKind) || EntityKind.UNKNOWN,
  isRelativeDate: (entity) => Boolean(entity?.extra?.relative),
  isShortDate: (entity) => Boolean(entity?.extra?.shortDate),
  isLongDate: (entity) => Boolean(entity?.extra?.longDate),
  isShortTime: (entity) => Boolean(entity?.extra?.shortTime),
  isLongTime: (entity) => Boolean(entity?.extra?.longTime),
  isDayOfWeek: (entity) => Boolean(entity?.extra?.dayOfWeek),
  isCollapsed: (entity) => Boolean(entity?.extra?.collapsed),
  hasDateFormat: (entity) => Boolean(entity?.extra && Object.values(entity.extra).some(Boolean)),
  dateFormatFlags: (entity) => entity?.extra || EMPTY_DATE_FLAGS,
  sameDateFormat: (a, b) => JSON.stringify(a?.extra || EMPTY_DATE_FLAGS) === JSON.stringify(b?.extra || EMPTY_DATE_FLAGS),
  isInPassMap: (passEntities, _entity, kind) => Boolean(passEntities && passEntities[kind]),
  create: (kind, fields = {}) => {
    const {offset = 0, length = 0, ...extra} = fields;
    return makeMemoryFormatRun({runKind: kind, start: offset, len: length, extra: Object.keys(extra).length ? extra : null});
  },
  createTextWithEntities: (text = '', entities = []) => deepFreeze({
    entityType: MEMORY_ENTITY_TYPES.RICH_TEXT_BUNDLE,
    body: text,
    formatRuns: entities
  })
});

export const memoryRichDocumentModel = freezeDomain({
  blockKind: () => RichBlockKind.UNKNOWN,
  blockTypeName: (block) => block?.entityType || 'unknown',
  textKind: () => RichTextKind.UNKNOWN,
  listItemKind: () => RichListItemKind.UNKNOWN,
  isRtl: () => false,
  isPart: () => false,
  isFullWidth: () => false,
  isAllowScrolling: () => false,
  isBordered: () => false,
  isStriped: () => false,
  isOpen: () => false,
  isReversed: () => false,
  isCellHeader: () => false,
  isCellAlignCenter: () => false,
  isCellAlignRight: () => false,
  isCellValignMiddle: () => false,
  isCellValignBottom: () => false,
  isListItemCheckbox: () => false,
  isListItemChecked: () => false,
  dateFormatFlags: () => undefined
});
