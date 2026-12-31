import {MEMORY_ENTITY_TYPES} from '../entities';

function makeEntityCheck(allowed) {
  const set = new Set(allowed);
  return (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value) && set.has(value.entityType));
}

function makeArrayOf(itemCheck) {
  return (value) => {
    if(!Array.isArray(value)) return false;
    for(let i = 0; i < value.length; ++i) {
      if(value[i] !== null && value[i] !== undefined && !itemCheck(value[i])) return false;
    }
    return true;
  };
}

const isAnyObject = (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const isNever = () => false;

const peer = makeEntityCheck([
  MEMORY_ENTITY_TYPES.USER,
  MEMORY_ENTITY_TYPES.GROUP,
  MEMORY_ENTITY_TYPES.CHANNEL,
  MEMORY_ENTITY_TYPES.EMPTY_PEER
]);

const fullPeer = makeEntityCheck([
  MEMORY_ENTITY_TYPES.USER_FULL,
  MEMORY_ENTITY_TYPES.CHAT_FULL
]);

const peerRef = makeEntityCheck([MEMORY_ENTITY_TYPES.PEER_REF]);

const message = makeEntityCheck([
  MEMORY_ENTITY_TYPES.MESSAGE,
  MEMORY_ENTITY_TYPES.SERVICE_MESSAGE,
  MEMORY_ENTITY_TYPES.EMPTY_MESSAGE
]);

const messageMedia = makeEntityCheck([MEMORY_ENTITY_TYPES.MEDIA_ENVELOPE]);
const photo = makeEntityCheck([MEMORY_ENTITY_TYPES.PHOTO]);
const mediaAsset = photo;
const dialog = makeEntityCheck([MEMORY_ENTITY_TYPES.DIALOG]);
const messageEntity = makeEntityCheck([MEMORY_ENTITY_TYPES.FORMAT_RUN]);

export const MEMORY_ENTITY_TYPE_CHECKS = Object.freeze({
  any: isAnyObject,
  peer,
  fullPeer,
  peerRef,
  userStatus: (value) => typeof value === 'string' || peer(value),
  peerPhoto: (value) => Boolean(value && typeof value === 'object' && ('url' in value || value.entityType === MEMORY_ENTITY_TYPES.PHOTO)),
  message,
  messageList: makeArrayOf(message),
  messageAction: (value) => Boolean(value && typeof value === 'object' && typeof value.actionType === 'string'),
  replyHeader: isNever,
  typingAction: (value) => Boolean(value && typeof value === 'object' && (value.entityType === MEMORY_ENTITY_TYPES.TYPING_ACTION || typeof value.actionKind === 'string')),
  forwardInfo: isNever,
  messageReplies: isNever,
  sponsoredMessages: isNever,
  searchPostsFlood: isNever,
  messageMedia,
  photo,
  document: isNever,
  webPage: isNever,
  game: isNever,
  mediaAsset,
  webPageAttribute: isNever,
  photoSize: isNever,
  fileLocation: isNever,
  extendedMedia: isNever,
  geoPoint: isNever,
  stickerSet: isNever,
  todoList: isNever,
  giveawayInfo: isNever,
  dialog,
  dialogFilter: isNever,
  authorization: isNever,
  chatRights: isNever,
  chatlistUpdates: isNever,
  inputMedia: isNever,
  sponsoredMessage: isNever,
  draft: isAnyObject,
  messageEntity,
  messageEntityList: makeArrayOf(messageEntity),
  richBlock: isAnyObject,
  richText: isAnyObject,
  richListItem: isAnyObject,
  richCell: isAnyObject,
  richPage: isAnyObject,
  notifySettings: (value) => dialog(value) || isAnyObject(value)
});
