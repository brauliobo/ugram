import getDialogIndexKey from '@appManagers/utils/dialogs/getDialogIndexKey';
import createHistoryStorage from '@appManagers/utils/messages/createHistoryStorage';
import getHistoryStorageKey, {getHistoryStorageType} from '@appManagers/utils/messages/getHistoryStorageKey';
import {
  AuthStateKind,
  DialogKind,
  DocumentKind,
  EntityKind,
  MediaKind,
  MessageActionKind,
  MessageKind,
  PeerFullKind,
  PeerKind,
  PeerRefKind,
  TypingActionKind
} from '@backend/model/kinds.js';
import {
  MEMORY_ENTITY_TYPES,
  deepFreeze,
  makeMemoryDialog,
  makeMemoryFormatRun,
  makeMemoryMediaEnvelope,
  makeMemoryMessage,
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

export const memoryPeerModel = Object.freeze({
  kind: peerKind,
  refKind: (ref) => REF_KINDS[ref?.refKind] || PeerRefKind.EMPTY,
  fullKind: (full) => FULL_KINDS[full?.entityType] || PeerFullKind.EMPTY,
  id: (peer) => peer?.id,
  peerId: resolvePeerId,
  isEmpty: (peer) => peerKind(peer) === PeerKind.EMPTY,
  isUser: (peer) => peer?.entityType === MEMORY_ENTITY_TYPES.USER,
  isChat: (peer) => peer?.entityType === MEMORY_ENTITY_TYPES.GROUP,
  isChannel,
  isBroadcast: (peer) => isChannel(peer) && !peer.flags.megagroup,
  isAnyGroup: (peer) => peer?.entityType === MEMORY_ENTITY_TYPES.GROUP || Boolean(peer?.flags?.megagroup),
  isSelf: (peer) => Boolean(peer?.flags?.self),
  isDeleted,
  isForbidden,
  isUnavailable: (peer) => Boolean(peer) &&
    (peer.entityType === MEMORY_ENTITY_TYPES.EMPTY_PEER || isDeleted(peer) || isForbidden(peer)),
  canSend: (peer) => Boolean(peer && !isDeleted(peer) && !isForbidden(peer) && !peer.flags.left && !peer.flags.deactivated),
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
  avatarColor: (peer) => peer && AVATAR_COLOR_NAMES[Math.abs(peer.colorIndex) % AVATAR_COLOR_NAMES.length],
  participantsCount: (full) => full?.memberCount
});

const isService = (msg) => msg?.entityType === MEMORY_ENTITY_TYPES.SERVICE_MESSAGE;
const isRegular = (msg) => msg?.entityType === MEMORY_ENTITY_TYPES.MESSAGE;
const isOutgoing = (msg) => Boolean(msg?.flags?.outgoing);
const senderPeerId = (msg) => msg?.senderId ?? msg?.peerId;

function buildLocal({service, id, mid, peer, peerId = resolvePeerId(peer), fromId, date, text, mediaDocument, mediaPhoto}) {
  const spec = {id: mid ?? id, peerId, senderId: fromId, sentAt: date, flags: {local: true}};
  if(service) return makeMemoryServiceMessage({...spec, actionType: null});
  const asset = mediaDocument || mediaPhoto;
  const attachment = asset ? makeMemoryMediaEnvelope({mediaKind: mediaDocument ? 'document' : 'photo', asset}) : null;
  return makeMemoryMessage({...spec, body: text, attachment});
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
  isOut: isOutgoing,
  isOutgoing,
  isPending: (msg) => Boolean(msg?.flags?.pending),
  isClientOnly: (msg) => Boolean(msg?.flags?.local),
  isUnread: (msg) => Boolean(msg?.flags?.unread),
  isOwn: (msg, myId) => isOutgoing(msg) || senderPeerId(msg) === myId,
  media: (msg, onlyInner) => msg?.attachment?.asset || (onlyInner ? undefined : msg?.attachment || undefined),
  mediaDuration: (msg) => msg?.attachment?.asset?.duration,
  senderPeerId,
  senderPeerIdOrName: (msg) => msg && {peerId: senderPeerId(msg)},
  buildLocal,
  createHistoryStorage,
  historyStorageKey: getHistoryStorageKey,
  historyStorageType: getHistoryStorageType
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
  isVideo,
  isAudio: (doc) => [DocumentKind.AUDIO, DocumentKind.VOICE].includes(documentKind(doc)),
  isVoice: (media) => documentKind(media?.asset) === DocumentKind.VOICE,
  isRound: (media) => documentKind(media?.asset) === DocumentKind.ROUND_VIDEO,
  hasVideo: (media) => isVideo(media?.asset),
  dimensions: (asset) => (asset?.width && asset.height ? {w: asset.width, h: asset.height} : undefined),
  duration: (doc) => doc?.duration,
  fileName: (asset) => asset?.fileName,
  isSpoiler: (media) => Boolean(media?.flags?.spoiler),
  previewLabel
});

export const memoryDialogModel = Object.freeze({
  kind: (dialog) => (dialog?.entityType === MEMORY_ENTITY_TYPES.DIALOG ? DialogKind.DIALOG : DialogKind.EMPTY),
  isDialog: (dialog) => dialog?.entityType === MEMORY_ENTITY_TYPES.DIALOG,
  getIndex: (dialog) => dialog && memoryDialogIndex(dialog),
  getIndexKey: getDialogIndexKey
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
  isInPassMap: (passEntities, _entity, kind) => Boolean(passEntities?.[kind])
});

export const memoryAuthModel = Object.freeze({
  stateKind: (state) => state?.kind || AuthStateKind.UNKNOWN,
  createState: (kind, fields) => deepFreeze({entityType: MEMORY_ENTITY_TYPES.AUTH_STATE, kind, ...fields})
});

export const memoryNotificationModel = Object.freeze({
  isMuted: (settingsOrDialog) => Boolean(settingsOrDialog?.notifyMuted)
});

export const memoryInputModel = Object.freeze({
  textWithEntities: createTextWithEntities,
  typingAction: (actionKind) => deepFreeze({entityType: MEMORY_ENTITY_TYPES.TYPING_ACTION, actionKind}),
  dialogPlaceholder: (peerId, extra) => makeMemoryDialog({peerId, ...extra})
});
