import {MEMORY_ENTITY_TYPES} from '../entities';

function makeEntityCheck(allowed) {
  const set = new Set(allowed);
  return (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value) && set.has(value.entityType));
}

const isAnyObject = (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const isNever = () => false;

const peer = makeEntityCheck([
  MEMORY_ENTITY_TYPES.USER,
  MEMORY_ENTITY_TYPES.GROUP,
  MEMORY_ENTITY_TYPES.CHANNEL,
  MEMORY_ENTITY_TYPES.EMPTY_PEER
]);

const photo = makeEntityCheck([MEMORY_ENTITY_TYPES.PHOTO]);
const document = makeEntityCheck([MEMORY_ENTITY_TYPES.DOCUMENT]);
const dialog = makeEntityCheck([MEMORY_ENTITY_TYPES.DIALOG]);
const message = makeEntityCheck([
  MEMORY_ENTITY_TYPES.MESSAGE,
  MEMORY_ENTITY_TYPES.SERVICE_MESSAGE,
  MEMORY_ENTITY_TYPES.EMPTY_MESSAGE
]);
const messageEntity = makeEntityCheck([MEMORY_ENTITY_TYPES.FORMAT_RUN]);

export const MEMORY_ENTITY_TYPE_CHECKS = Object.freeze({
  peer,
  fullPeer: makeEntityCheck([MEMORY_ENTITY_TYPES.USER_FULL, MEMORY_ENTITY_TYPES.CHAT_FULL]),
  peerRef: makeEntityCheck([MEMORY_ENTITY_TYPES.PEER_REF]),
  userStatus: (value) => typeof value === 'string' || peer(value),
  message,
  messageList: (value) => Array.isArray(value) && value.every((item) => !item || message(item)),
  messageAction: (value) => typeof value?.actionType === 'string',
  typingAction: (value) => typeof value?.actionKind === 'string',
  messageMedia: makeEntityCheck([MEMORY_ENTITY_TYPES.MEDIA_ENVELOPE]),
  gift: makeEntityCheck([MEMORY_ENTITY_TYPES.GIFT]),
  webPage: makeEntityCheck([MEMORY_ENTITY_TYPES.WEB_PAGE]),
  extendedMedia: isNever,
  document,
  inputMedia: makeEntityCheck([MEMORY_ENTITY_TYPES.INPUT_MEDIA]),
  mediaAsset: (value) => photo(value) || document(value),
  dialog,
  messageEntity,
  messageEntityList: (value) => Array.isArray(value) && value.every(messageEntity),
  richText: isNever,
  peerPhoto: (value) => photo(value) || isAnyObject(value),
  authState: makeEntityCheck([MEMORY_ENTITY_TYPES.AUTH_STATE]),
  notifySettings: (value) => dialog(value) || isAnyObject(value),
  notifySettingsUpdate: makeEntityCheck([MEMORY_ENTITY_TYPES.NOTIFY_SETTINGS_UPDATE]),
  notifyPeer: makeEntityCheck([MEMORY_ENTITY_TYPES.NOTIFY_TARGET]),
  participant: makeEntityCheck([MEMORY_ENTITY_TYPES.PARTICIPANT]),
  adminLogEvent: isNever,
  missingInvitee: isNever,
  peerSettings: makeEntityCheck([MEMORY_ENTITY_TYPES.PEER_SETTINGS]),
  photoSize: makeEntityCheck([MEMORY_ENTITY_TYPES.PHOTO_SIZE]),
  fileLocation: makeEntityCheck([MEMORY_ENTITY_TYPES.FILE_LOCATION]),
  replyHeader: makeEntityCheck([MEMORY_ENTITY_TYPES.REPLY_HEADER]),
  searchFilter: makeEntityCheck([MEMORY_ENTITY_TYPES.SEARCH_FILTER]),
  draft: makeEntityCheck([MEMORY_ENTITY_TYPES.DRAFT]),
  chatRights: isNever,
  autoDownloadSettings: isAnyObject,
  wallPaper: isAnyObject,
  baseTheme: isAnyObject,
  themeSettings: isAnyObject,
  chatTheme: isAnyObject,
  langPackDifference: isAnyObject,
  langPackString: isAnyObject,
  country: isAnyObject
});
