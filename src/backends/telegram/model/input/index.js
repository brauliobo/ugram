import {searchFilter} from './search.js';
import {invoice, paymentCredentials, storePayment} from './payment.js';
import {privacyKey, privacyRule} from './privacy.js';
import {media, replyTarget} from './media.js';
import {
  collectible,
  emojiStatusCollectible,
  emptyPeer,
  geoPoint,
  groupCallRef,
  notifyScope,
  notifySettings,
  peerFromMessage,
  stickerSetRef,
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
  emptyPeer
});
