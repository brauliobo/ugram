import {searchFilter} from './search.js';
import {currencyAmount, invoice, paymentCredentials, paymentRequestedInfo, storePayment} from './payment.js';
import {privacyKey, privacyRule} from './privacy.js';
import {media, replyTarget, todoItem} from './media.js';
import {
  chatBannedRights,
  collectible,
  document,
  emojiStatus,
  emojiStatusCollectible,
  emptyPeer,
  geoPoint,
  groupCallRef,
  notifyScope,
  notifySettings,
  participantsFilter,
  peerFromMessage,
  reaction,
  reactionCount,
  stickerSetRef,
  textWithEntities,
  webFileLocation
} from './misc.js';

export default Object.freeze({
  searchFilter,
  invoice,
  storePayment,
  paymentCredentials,
  privacyKey,
  privacyRule,
  media,
  replyTarget,
  groupCallRef,
  geoPoint,
  collectible,
  webFileLocation,
  notifyScope,
  notifySettings,
  stickerSetRef,
  emojiStatusCollectible,
  peerFromMessage,
  emptyPeer,
  paymentRequestedInfo,
  currencyAmount,
  participantsFilter,
  reaction,
  reactionCount,
  textWithEntities,
  document,
  chatBannedRights,
  emojiStatus,
  todoItem
});
