import getDialogIndexKey from '@/backends/shared/dialogs/getDialogIndexKey';
import {getPinnedIndexByPosition} from '@/backends/shared/dialogs/getDialogPinnedIndex';
import canVideoBeAnimated from '@/backends/shared/docs/canVideoBeAnimated';
import isUnreadByReadCursor from '@/backends/shared/messages/isUnreadByReadCursor';
import deepEqual from '@helpers/object/deepEqual';
import {historyStorageFactory} from '@/backends/shared/messages/createHistoryStorage';
import {getHistoryStorageType, historyKey, searchKey} from '@/backends/shared/messages/historyKeys';
import {
  AuthStateKind,
  ChatRight,
  DialogKind,
  DocumentKind,
  EntityKind,
  FileLocationKind,
  MediaKind,
  MessageActionKind,
  MessageKind,
  ParticipantRole,
  PeerFullKind,
  PeerKind,
  PeerRefKind,
  PhotoSizeKind,
  ReplyHeaderKind,
  SEND_CHAT_RIGHTS,
  TypingActionKind
} from '@backend/model/kinds.js';
import {NotifyScopeKind, ReplyTargetKind, SearchFilterKind, participantsFilter} from '@backend/model/input.js';
import {
  MEMORY_ENTITY_TYPES,
  deepFreeze,
  makeMemoryDialog,
  makeMemoryDocument,
  makeMemoryFormatRun,
  makeMemoryMediaEnvelope,
  makeMemoryMessage,
  makeMemoryPhoto,
  makeMemoryServiceMessage,
  memoryDialogIndex
} from '../entities';

const AVATAR_COLOR_NAMES = Object.freeze(['red', 'orange', 'violet', 'green', 'cyan', 'blue', 'pink']);

const PEER_KINDS = Object.freeze({
  [MEMORY_ENTITY_TYPES.USER]: PeerKind.USER,
  [MEMORY_ENTITY_TYPES.GROUP]: PeerKind.GROUP,
  [MEMORY_ENTITY_TYPES.CHANNEL]: PeerKind.CHANNEL
});

const REF_KINDS = Object.freeze({user: PeerRefKind.USER, chat: PeerRefKind.CHAT, channel: PeerRefKind.CHANNEL});

const FULL_KINDS = Object.freeze({
  [MEMORY_ENTITY_TYPES.USER_FULL]: PeerFullKind.USER,
  [MEMORY_ENTITY_TYPES.CHAT_FULL]: PeerFullKind.CHAT
});

const ACTION_KINDS = Object.freeze({
  chatCreate: MessageActionKind.CHAT_CREATE,
  chatEditTitle: MessageActionKind.CHAT_EDIT_TITLE,
  chatAddUser: MessageActionKind.CHAT_ADD_USER,
  chatDeleteUser: MessageActionKind.CHAT_DELETE_USER,
  pinMessage: MessageActionKind.PIN_MESSAGE,
  channelCreate: MessageActionKind.CHANNEL_CREATE
});

const DOCUMENT_LABELS = Object.freeze({
  [DocumentKind.VIDEO]: 'Video',
  [DocumentKind.ROUND_VIDEO]: 'Video message',
  [DocumentKind.VOICE]: 'Voice message',
  [DocumentKind.AUDIO]: 'Audio'
});

const peerKind = (peer) => PEER_KINDS[peer?.entityType] || PeerKind.EMPTY;
const entity = (entityType, fields) => Object.freeze({entityType, ...fields});

function resolvePeerId(refOrId) {
  if(typeof refOrId === 'number') return refOrId;
  switch(refOrId?.entityType) {
    case MEMORY_ENTITY_TYPES.PEER_REF:
      if(refOrId.refKind === 'user') return refOrId.targetId;
      return REF_KINDS[refOrId.refKind] ? -Math.abs(refOrId.targetId) : 0;
    case MEMORY_ENTITY_TYPES.USER:
      return refOrId.id;
    case MEMORY_ENTITY_TYPES.GROUP:
    case MEMORY_ENTITY_TYPES.CHANNEL:
      return -Math.abs(refOrId.id);
    default:
      return 0;
  }
}

const isDeleted = (peer) => Boolean(peer?.flags?.deleted);
const isForbidden = (peer) => Boolean(peer?.flags?.kicked);
const isChannel = (peer) => peer?.entityType === MEMORY_ENTITY_TYPES.CHANNEL;
const isAnyGroup = (peer) => peer?.entityType === MEMORY_ENTITY_TYPES.GROUP || Boolean(peer?.flags?.megagroup);
const canSend = (peer) =>
  Boolean(peer && !isDeleted(peer) && !isForbidden(peer) && !peer.flags.left && !peer.flags.deactivated);

export const memoryPeerModel = Object.freeze({
  kind: peerKind,
  refKind: (ref) => REF_KINDS[ref?.refKind] || PeerRefKind.EMPTY,
  fullKind: (full) => FULL_KINDS[full?.entityType] || PeerFullKind.EMPTY,
  id: (peer) => peer?.id,
  peerId: (ref, myId) => (ref?.isSelf && myId !== undefined ? myId : resolvePeerId(ref)),
  isEmpty: (peer) => peerKind(peer) === PeerKind.EMPTY,
  isUser: (peer) => peer?.entityType === MEMORY_ENTITY_TYPES.USER,
  isChat: (peer) => peer?.entityType === MEMORY_ENTITY_TYPES.GROUP,
  isChannel,
  isBroadcast: (peer) => !!peer?.flags?.broadcast,
  isBroadcastChannel: (peer) => isChannel(peer) && !peer.flags.megagroup,
  isForum: (peer) => !!peer?.flags?.forum,
  isAnyGroup,
  isLikeGroup: isAnyGroup,
  isLeft: (peer) => Boolean(peer?.flags?.left),
  isKicked: isForbidden,
  isSelf: (peer) => Boolean(peer?.flags?.self),
  isRegularUser: (peer) => peer?.entityType === MEMORY_ENTITY_TYPES.USER && !isDeleted(peer) && !peer.flags?.bot && !peer.flags?.support,
  isDeleted,
  isForbidden,
  isUnavailable: (peer) => Boolean(peer) &&
    (peer.entityType === MEMORY_ENTITY_TYPES.EMPTY_PEER || isDeleted(peer) || isForbidden(peer)),
  canSend,
  hasRights: (peer, action = ChatRight.SEND_MESSAGES) =>
    SEND_CHAT_RIGHTS.has(action) ? canSend(peer) : !!peer?.flags?.creator,
  canViewParticipants: (full) => Boolean(full?.flags?.canViewParticipants),
  canClearHistory: (peer) => Boolean(peer && !isForbidden(peer)),
  hasSettingFlag: (settings, key) => Boolean(settings?.flags?.[key]),
  title: (peer) => {
    if(!peer) return '';
    if(peer.entityType !== MEMORY_ENTITY_TYPES.USER) return peer.title;
    return [peer.firstName, peer.lastName].filter(Boolean).join(' ').trim();
  },
  firstName: (peer) => peer?.firstName || '',
  lastName: (peer) => peer?.lastName || '',
  activeUsernames: (peer) => (peer?.handle ? [peer.handle] : []),
  hasPhoto: (peer) => Boolean(peer?.avatar),
  photo: (peer) => peer?.avatar || undefined,
  photoId: (photo) => photo?.id,
  avatarColor: (peer) => peer && AVATAR_COLOR_NAMES[Math.abs(peer.colorIndex) % AVATAR_COLOR_NAMES.length],
  colorIndex: (peer) => (peer ? peer.colorIndex : -1),
  defaultColorIndex: (peer) => Math.abs(peer.id) % AVATAR_COLOR_NAMES.length,
  participantsCount: (full) => full?.memberCount,
  reportedParticipantsCount: (full) => full?.memberCount,
  notifySettings: () => undefined
});

const isService = (msg) => msg?.entityType === MEMORY_ENTITY_TYPES.SERVICE_MESSAGE;
const isRegular = (msg) => msg?.entityType === MEMORY_ENTITY_TYPES.MESSAGE;
const isOut = (msg) => Boolean(msg?.flags?.outgoing);
const senderPeerId = (msg) => msg?.senderId ?? msg?.peerId;

function buildLocal({service, id, mid, peerId, fromId, date, text, mediaDocument, mediaPhoto}) {
  const spec = {id: mid ?? id, peerId, senderId: fromId, sentAt: date, flags: {local: true}};
  if(service) return makeMemoryServiceMessage({...spec, actionType: null});
  const asset = mediaDocument || mediaPhoto;
  const attachment = asset ? makeMemoryMediaEnvelope({mediaKind: mediaDocument ? 'document' : 'photo', asset}) : null;
  return makeMemoryMessage({...spec, body: text, attachment});
}

function getHistoryStorageKey(options) {
  const {inputFilter, savedReaction} = options;
  const filter = inputFilter?.filterKind ?? (savedReaction && SearchFilterKind.EMPTY);
  return historyKey(options, searchKey(options, filter, savedReaction));
}

export const memoryMessageModel = Object.freeze({
  kind: (msg) => {
    if(isRegular(msg)) return MessageKind.REGULAR;
    return isService(msg) ? MessageKind.SERVICE : MessageKind.EMPTY;
  },
  isEmpty: (msg) => !isRegular(msg) && !isService(msg),
  isService,
  isRegular,
  actionKind: (actionOrMessage) => {
    const action = actionOrMessage?.serviceAction || actionOrMessage;
    return ACTION_KINDS[action?.actionType] || MessageActionKind.UNKNOWN;
  },
  typingActionKind: (action) => action?.actionKind || TypingActionKind.UNKNOWN,
  isOut,
  isOutgoing: (msg) => Boolean(msg?.flags?.pending),
  isPending: (msg) => Boolean(msg?.flags?.pending),
  isClientOnly: (msg) => Boolean(msg?.flags?.local),
  canDelete: (msg) => Boolean(msg),
  isUnread: (msg) => Boolean(msg?.flags?.unread),
  isOwn: (msg, myId) => isOut(msg) || senderPeerId(msg) === myId,
  serviceAction: (msg) => msg?.serviceAction,
  attachment: (msg) => msg?.attachment,
  date: (msg) => msg?.sentAt,
  id: (msg) => msg?.id,
  text: (msg) => msg?.body || '',
  contentDetails: (msg) => ({
    mid: msg.id,
    date: msg.sentAt,
    media: msg.attachment,
    document: msg.attachment?.mediaKind === 'document' ? msg.attachment.asset : undefined,
    previewUrl: msg.attachment?.url,
    entities: msg.formatRuns.map(({runKind, start, len, extra}) => ({
      kind: runKind, offset: start, length: len, url: extra?.url
    }))
  }),
  media: (msg, onlyInner) => msg?.attachment?.asset || (onlyInner ? undefined : msg?.attachment || undefined),
  mediaDuration: (msg) => msg?.attachment?.asset?.duration,
  peerId: (msg) => msg?.peerId,
  senderPeerId,
  senderPeerIdOrName: (msg) => msg && {peerId: senderPeerId(msg)},
  buildLocal,
  createHistoryStorage: historyStorageFactory(getHistoryStorageKey),
  historyStorageKey: getHistoryStorageKey,
  linkTargetId: (_peer, id) => id,
  historyStorageType: getHistoryStorageType,
  replyHeaderKind: (source) => {
    const header = isRegular(source) ? source.replyTo : source;
    return header?.headerKind || ReplyHeaderKind.NONE;
  },
  replyInfo: (message) => message?.replyTo,
  editDate: (msg) => msg?.editedAt ?? undefined,
  actionDetails: (source) => {
    const action = source?.serviceAction || source;
    if(!action) return;
    const {actionType, ...details} = action;
    return details;
  },
  typingActionDetails: () => undefined,
  serviceActionLabel: (msg) => msg?.serviceAction?.actionType || 'Service message',
  canSaveMedia: (msg, noForwards) => Boolean(msg?.attachment) && !noForwards && !msg.flags.noForwards,
  canSeeMedia: (msg) => Boolean(msg?.attachment) && !msg.attachment.ttlSeconds,
  serverId: (messageId) => messageId,
  clearId: (messageId) => messageId,
  isTempId: () => false,
  pendingId: () => undefined,
  isUnreadByReadCursor,
  isOutAlwaysRead: (peer, msg, myId) => Boolean(msg) && (msg.peerId === myId || (isChannel(peer) && !peer.flags.megagroup)),
  isMentionUnread: () => false,
  isEmptySearchFilter: (filter) => !filter || filter.filterKind === SearchFilterKind.EMPTY,
  searchFilterKind: (filter) => filter?.filterKind || SearchFilterKind.UNKNOWN,
  searchFilterType: (filter) => filter?.filterKind || SearchFilterKind.EMPTY,
  filterMessages: (messages, kind) => {
    const list = messages || [];
    if(kind === SearchFilterKind.EMPTY) return list;
    return list.filter((msg) => {
      if(!msg) return false;
      if(kind === SearchFilterKind.PINNED) return Boolean(msg.flags?.pinned);
      if(!isRegular(msg)) return false;
      if(kind === SearchFilterKind.URL) return /https?:\/\//.test(msg.body || '');
      const att = msg.attachment;
      if(!att || att.ttlSeconds) return false;
      const docKind = att.asset?.documentKind;
      switch(kind) {
        case SearchFilterKind.PHOTOS: return att.mediaKind === 'photo';
        case SearchFilterKind.VIDEO: return att.mediaKind === 'document' && docKind === DocumentKind.VIDEO;
        case SearchFilterKind.PHOTO_VIDEO: return att.mediaKind === 'photo' || (att.mediaKind === 'document' && docKind === DocumentKind.VIDEO);
        case SearchFilterKind.DOCUMENT: return att.mediaKind === 'document' && (!docKind || docKind === DocumentKind.EMPTY);
        case SearchFilterKind.VOICE: return att.mediaKind === 'document' && docKind === DocumentKind.VOICE;
        case SearchFilterKind.ROUND_VOICE: return att.mediaKind === 'document' && (docKind === DocumentKind.VOICE || docKind === DocumentKind.ROUND_VIDEO);
        case SearchFilterKind.MUSIC: return att.mediaKind === 'document' && docKind === DocumentKind.AUDIO;
        default: return false;
      }
    });
  }
});

const MEDIA_KINDS = Object.freeze({photo: MediaKind.PHOTO, document: MediaKind.DOCUMENT, empty: MediaKind.EMPTY});

const mediaKind = (media) => (media ? MEDIA_KINDS[media.mediaKind] || MediaKind.UNSUPPORTED : MediaKind.EMPTY);
const documentKind = (doc) => doc?.documentKind || DocumentKind.EMPTY;
const isVideo = (doc) => [DocumentKind.VIDEO, DocumentKind.ROUND_VIDEO].includes(documentKind(doc));

function previewLabel(media, {emptyLabel = '', fallbackLabel = 'Media', documentFallbackLabel = 'File', includeFileName = true} = {}) {
  switch(mediaKind(media)) {
    case MediaKind.EMPTY:
      return emptyLabel;
    case MediaKind.PHOTO:
      return 'Photo';
    case MediaKind.DOCUMENT:
      return DOCUMENT_LABELS[documentKind(media.asset)] || (includeFileName && media.asset.fileName) || documentFallbackLabel;
    default:
      return fallbackLabel;
  }
}

export const memoryMediaModel = Object.freeze({
  kind: mediaKind,
  isEmpty: (media) => mediaKind(media) === MediaKind.EMPTY,
  isUnsupported: (media) => mediaKind(media) === MediaKind.UNSUPPORTED,
  isPhoto: (asset) => asset?.entityType === MEMORY_ENTITY_TYPES.PHOTO,
  isDocument: (asset) => asset?.entityType === MEMORY_ENTITY_TYPES.DOCUMENT,
  documentKind,
  mimeType: (doc) => doc?.mimeType,
  isVideo,
  isAudio: (doc) => [DocumentKind.AUDIO, DocumentKind.VOICE].includes(documentKind(doc)),
  isVoice: (media) => documentKind(media?.asset) === DocumentKind.VOICE,
  isRound: (media) => documentKind(media?.asset) === DocumentKind.ROUND_VIDEO,
  hasVideo: (media) => isVideo(media?.asset),
  dimensions: (asset) => (asset?.width && asset.height ? {w: asset.width, h: asset.height} : undefined),
  duration: (doc) => doc?.duration,
  fileName: (asset) => asset?.fileName,
  documentName: (asset) => asset?.fileName,
  isSpoiler: (media) => Boolean(media?.flags?.spoiler),
  previewLabel,
  isAnimated: (doc) => documentKind(doc) === DocumentKind.ANIMATED,
  isSticker: (doc) => documentKind(doc) === DocumentKind.STICKER,
  isCustomEmoji: (doc) => documentKind(doc) === DocumentKind.CUSTOM_EMOJI,
  choosePhotoSize: ({width: w, height: h}) =>
    entity(MEMORY_ENTITY_TYPES.PHOTO_SIZE, {sizeKind: w ? PhotoSizeKind.SIZE : PhotoSizeKind.EMPTY, w, h}),
  photoSizeKind: (size) => size?.sizeKind || PhotoSizeKind.EMPTY,
  createPhotoSize: (fields) => entity(MEMORY_ENTITY_TYPES.PHOTO_SIZE, {sizeKind: PhotoSizeKind.SIZE, ...fields}),
  createStrippedPhoto: (bytes) => entity(MEMORY_ENTITY_TYPES.PHOTO, {id: 0, bytes}),
  createPreviewDocumentMessage: ({file, isAudio, isPhoto, duration}) => {
    const asset = isPhoto ? makeMemoryPhoto({id: 0}) : makeMemoryDocument({
      id: 0,
      fileName: file.name,
      documentKind: isAudio ? DocumentKind.AUDIO : DocumentKind.FILE,
      duration
    });
    const attachment = makeMemoryMediaEnvelope({mediaKind: isPhoto ? 'photo' : 'document', asset});
    return makeMemoryMessage({id: 0, peerId: 0, senderId: 0, attachment, flags: {outgoing: true, pending: true}});
  },
  canVideoBeAnimated,
  documentUrl: (doc) => doc.url,
  downloadDetails: ({media, location}) => {
    const source = media || location;
    return {fileName: source.fileName || String(source.id), url: source.url};
  },
  photoDownloadOptions: ({id, url}) =>
    ({location: entity(MEMORY_ENTITY_TYPES.FILE_LOCATION, {locationKind: FileLocationKind.PHOTO, id, url})}),
  documentDownloadOptions: ({id, url, fileName}) =>
    ({location: entity(MEMORY_ENTITY_TYPES.FILE_LOCATION, {locationKind: FileLocationKind.DOCUMENT, id, url, fileName})}),
  fileLocationKind: (location) => location?.locationKind || FileLocationKind.UNKNOWN,
  fileLocationKey: ({locationKind, id}) => [locationKind, id].filter(Boolean).join('_')
});

export const memoryDialogModel = Object.freeze({
  kind: (dialog) => (dialog?.entityType === MEMORY_ENTITY_TYPES.DIALOG ? DialogKind.DIALOG : DialogKind.EMPTY),
  isDialog: (dialog) => dialog?.entityType === MEMORY_ENTITY_TYPES.DIALOG,
  isUnread: (dialog) => Boolean(dialog && (dialog.unreadCount > 0 || dialog.flags?.unreadMark)),
  getIndex: (dialog) => dialog && memoryDialogIndex(dialog),
  getIndexKey: getDialogIndexKey,
  pinnedIndex: getPinnedIndexByPosition,
  key: (dialog) => dialog?.peerId,
  draftsAreEqual: (draft1, draft2) => deepEqual(draft1, draft2, ['date']),
  topMessageId: (dialog) => dialog?.topMessageId,
  unreadCount: (dialog) => dialog?.unreadCount,
  readInboxMaxId: (dialog) => dialog?.readInboxMaxId,
  readOutboxMaxId: (dialog) => dialog?.readOutboxMaxId,
  folderId: (dialog) => dialog?.folderId,
  notifySettings: (dialog) => dialog
});

const createTextWithEntities = (text = '', entities = []) => deepFreeze({
  entityType: MEMORY_ENTITY_TYPES.RICH_TEXT_BUNDLE,
  body: text,
  formatRuns: entities
});

export const memoryEntityModel = Object.freeze({
  kind: (entity) => entity?.runKind || EntityKind.UNKNOWN,
  create: (kind, {offset = 0, length = 0, ...extra} = {}) =>
    makeMemoryFormatRun({runKind: kind, start: offset, len: length, extra: Object.keys(extra).length ? extra : null}),
  createTextWithEntities,
  isInPassMap: (passEntities, _entity, kind) => Boolean(passEntities?.[kind]),
  expandBlockquotes: (entities = []) => entities,
  mentionPeerId: (entity) => entity?.extra?.mentionPeerId
});

export const memoryParticipantModel = Object.freeze({
  peerId: (participant) => participant?.peerId,
  role: (participant) => participant?.role || ParticipantRole.EMPTY,
  isSelf: (participant) => Boolean(participant?.flags?.self),
  isRegularMember: (participant) => participant?.role === ParticipantRole.MEMBER,
  isRegularChannelMember: (participant) => participant?.role === ParticipantRole.MEMBER
});

export const memoryAuthModel = Object.freeze({
  stateKind: (state) => state?.kind || AuthStateKind.UNKNOWN,
  createState: (kind, fields) => deepFreeze({entityType: MEMORY_ENTITY_TYPES.AUTH_STATE, kind, ...fields}),
  createLangPack: (details) => deepFreeze({...details}),
  langPackDetails: (pack) => pack,
  createLangPackString: (key, value) => ({key, value}),
  resolveLangPackString: ({value}, selectPluralRule) => {
    if(typeof value === 'string') return value;
    const rule = selectPluralRule();
    return rule && (value[`${rule}_value`] || value.other_value);
  },
  countryTranslation: ({defaultName, name}) => name && {key: defaultName, value: name}
});

const VALID_NOTIFY_SCOPES = new Set(Object.values(NotifyScopeKind));

export const memoryNotificationModel = Object.freeze({
  isMuted: (settingsOrDialog) => Boolean(settingsOrDialog?.notifyMuted),
  isNotifyPeer: (target) => target?.scope === 'peer',
  notifyScopeKind: (target) => (VALID_NOTIFY_SCOPES.has(target?.scope) ? target.scope : undefined),
  notifySettings: (update) => update?.notifySettings,
  mutedUntil: () => undefined,
  toPeerNotifySettings: (settings) => entity(MEMORY_ENTITY_TYPES.NOTIFY_SETTINGS, settings),
  toInputNotifySettings: (settings, patch) => entity(MEMORY_ENTITY_TYPES.NOTIFY_SETTINGS, {...settings, ...patch})
});

export const memoryInputModel = Object.freeze({
  textWithEntities: createTextWithEntities,
  typingAction: (actionKind, details) => deepFreeze({entityType: MEMORY_ENTITY_TYPES.TYPING_ACTION, actionKind, ...details}),
  dialogPlaceholder: (peerId, extra) => makeMemoryDialog({peerId, ...extra}),
  searchFilter: (filterKind = SearchFilterKind.EMPTY, options) =>
    entity(MEMORY_ENTITY_TYPES.SEARCH_FILTER, {filterKind, ...options}),
  replyTarget: (spec) => entity(MEMORY_ENTITY_TYPES.REPLY_HEADER, {
    ...spec,
    headerKind: spec.kind === ReplyTargetKind.STORY ? ReplyHeaderKind.STORY : ReplyHeaderKind.MESSAGE
  }),
  draft: (fields) => entity(MEMORY_ENTITY_TYPES.DRAFT, fields),
  media: (spec) => entity(MEMORY_ENTITY_TYPES.INPUT_MEDIA, spec),
  participantsFilter
});
