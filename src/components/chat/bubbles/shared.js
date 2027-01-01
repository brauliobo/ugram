import Icon from '@components/icon';
import IS_CALL_SUPPORTED from '@environment/callSupport';
import {IS_SAFARI} from '@environment/userAgent';
import {makeMediaSize} from '@helpers/mediaSize';
import {i18n} from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import backend from '@backend';
import {MessageActionKind, SearchFilterKind, SpecialPeerKind} from '@backend/model';
import {NULL_PEER_ID} from '@backend/constants';

export const USER_REACTIONS_INLINE = false;
export const TEST_BUBBLES_DELETION = false;
export const USE_MEDIA_TAILS = false;
const IGNORE_ACTIONS_ARRAY = [
    [MessageActionKind.HISTORY_CLEAR, true],
    [MessageActionKind.CHAT_CREATE, (message) => backend.model.message.isOut(message)],
    [MessageActionKind.CHANNEL_MIGRATE_FROM, true],
    [MessageActionKind.CHAT_MIGRATE_TO, true],
    [MessageActionKind.CONTACT_SIGN_UP, true]
];
export const IGNORE_ACTIONS = new Map(IGNORE_ACTIONS_ARRAY);
export const SERVICE_AS_REGULAR = new Set();
if(IS_CALL_SUPPORTED) {
    SERVICE_AS_REGULAR.add(MessageActionKind.PHONE_CALL);
}
// Service actions whose inline photo (suggested profile photo, or a group/channel
// avatar change) is shown via wrapServiceMediaBubble. `filter`/`useSearch` drive
// the media-viewer opened on click; `suggest` adds the receiving-side accept flow.
export const PHOTO_BUBBLE_ACTIONS = {
    [MessageActionKind.SUGGEST_PROFILE_PHOTO]: {filter: SearchFilterKind.PHOTO_VIDEO, useSearch: false, suggest: true},
    [MessageActionKind.CHAT_EDIT_PHOTO]: {filter: SearchFilterKind.CHAT_PHOTOS},
    [MessageActionKind.CHANNEL_EDIT_PHOTO]: {filter: SearchFilterKind.CHAT_PHOTOS},
    [MessageActionKind.CHAT_EDIT_VIDEO]: {filter: SearchFilterKind.CHAT_PHOTOS},
    [MessageActionKind.CHANNEL_EDIT_VIDEO]: {filter: SearchFilterKind.CHAT_PHOTOS}
};
// const TEST_SCROLL_TIMES: number = undefined;
// let TEST_SCROLL = TEST_SCROLL_TIMES;
let queueId = 0;
export function nextQueueId() {
  return ++queueId;
}
export const SPONSORED_MESSAGE_ID_OFFSET = 1;
export const STICKY_OFFSET = 3;
export const SCROLLED_DOWN_THRESHOLD = 300;
export const PEER_CHANGED_ERROR = new Error('peer changed');
export const DO_NOT_SLICE_VIEWPORT = false;
export const DO_NOT_SLICE_VIEWPORT_ON_RENDER = false;
export const DO_NOT_SLICE_VIEWPORT_ON_SCROLL = IS_SAFARI;
export const DO_NOT_UPDATE_MESSAGE_VIEWS = false;
export const DO_NOT_UPDATE_MESSAGE_REACTIONS = false;
export const DO_NOT_UPDATE_MESSAGE_REPLY = false;
export const GLOBAL_MIDS = true;
export const BIG_EMOJI_SIZES = {
    1: 96,
    2: 90,
    3: 84,
    4: 72,
    5: 60,
    6: 48,
    7: 36
};
export const BIG_EMOJI_SIZES_LENGTH = Object.keys(BIG_EMOJI_SIZES).length;
// * the bubble flash and the found text inside it: the flash goes first, the text part stays
// * on a while longer and fades (tdesktop: activeFadeIn + fadeWrap + activeFadeOut)
export const BUBBLE_HIGHLIGHT_DURATION = 2000;
export const BUBBLE_TEXT_HIGHLIGHT_DURATION = 4000;
// * parts of `.message` that are not the message text (link preview / fact-check boxes included)
export const BUBBLE_TEXT_HIGHLIGHT_SKIP = '.time, .reactions, .reply, .code-header, .webpage';
export const TOPIC_ICON_SIZE = makeMediaSize(64, 64);
export const webPageTypes = {
    telegram_channel: 'Chat.Message.ViewChannel',
    telegram_megagroup: 'OpenGroup',
    telegram_bot: 'Chat.Message.ViewBot',
    telegram_botapp: 'Chat.Message.ViewApp',
    telegram_user: 'Chat.Message.SendMessage',
    telegram_chatlist: 'OpenChatlist',
    telegram_story: 'OpenStory',
    telegram_channel_boost: 'BoostLinkButton',
    telegram_giftcode: 'Open',
    telegram_chat: 'OpenGroup',
    telegram_livestream: 'VoipChannelJoinVoiceChatUrl',
    telegram_nft: 'StarGiftLinkButton',
    telegram_collection: 'StarGiftCollectionLinkButton',
    telegram_story_album: 'ViewStoryAlbum',
    telegram_megagroup_request: 'Chat.Message.RequestToJoin',
    telegram_stickerset: 'OpenStickers',
    telegram_call: 'JoinCall',
    telegram_aicomposetone: 'AiEditor.Chat.ViewStyle'
};
// size (px) of the compact right-aligned sticker-set / custom-emoji preview grid in a webpage bubble
export const STICKER_SET_PREVIEW_BOX_SIZE = 56;
// `text_color`-flagged custom-emoji sets are tinted with the message text color (= EMOJI_TEXT_COLOR)
export const STICKER_SET_EMOJI_TEXT_COLOR = 'primary-text-color';
export const serviceMessageActionsWithReply = [
    MessageActionKind.TODO_APPEND_TASKS,
    MessageActionKind.TODO_COMPLETIONS,
    MessageActionKind.POLL_APPEND_ANSWER,
    MessageActionKind.POLL_DELETE_ANSWER
];
export const webPageTypesSiteNames = {
    telegram_livestream: 'PeerInfo.Action.LiveStream'
};
let resolveAdminLog;
let adminLogResolverPromise;
export const ensureAdminLogResolver = () => {
    if(resolveAdminLog)
        return;
    return adminLogResolverPromise !== null && adminLogResolverPromise !== void 0 ? adminLogResolverPromise : (adminLogResolverPromise = (async() => {
        const module = await import('@components/chat/bubbleParts/adminLogsResolver/index.js');
        resolveAdminLog = module.resolveAdminLog;
    })());
};
let rerenderLogBubblesCallbacks;
if(import.meta.hot) {
    rerenderLogBubblesCallbacks = [];
        import.meta.hot.accept('@components/chat/bubbleParts/adminLogsResolver/index.js', (module) => {
        if(!module)
            return;
        const {resolveAdminLog: newResolveAdminLog} = module;
        resolveAdminLog = newResolveAdminLog;
        rerenderLogBubblesCallbacks.forEach(callback => callback());
    });
}
export function getMainMidForGrouped(mids) {
    return Math.min(...mids);
}
export const getSponsoredPhoto = (sponsoredMessage) => {
    return sponsoredMessage.photo;
    // const peerId = getPeerId(sponsoredMessage.from_id);
    // if(peerId !== NULL_PEER_ID) {
    //   return;
    // }
    // let photo: Photo.photo | MTChat.channel;
    // const chatInvite = sponsoredMessage.chat_invite;
    // const webPage = sponsoredMessage.webpage;
    // if(chatInvite) {
    //   photo = (chatInvite as ChatInvite.chatInvite).photo as Photo.photo;
    //   photo ||= (chatInvite as ChatInvite.chatInvitePeek).chat as MTChat.channel;
    // } else if(webPage) {
    //   photo = webPage.photo as Photo.photo;
    // }
    // return photo;
};
export function shouldShowBubbleSenderName({
  chat,
  message,
  isOut,
  isSponsored,
  storyFromPeerId,
  guestChatViaFromId,
  replyTo,
  showNameForVerificationCodes,
  myId = backend.session.peekMyId()
}) {
  if(isSponsored) {
    return false;
  }
  const isSavedMessages = chat.peerId === myId;
  const iPostedAsSomeoneElse = backend.model.message.senderPeerId(message) !== myId && !chat.isMonoforum;
  const isIncomingOrAliasSender = (iPostedAsSomeoneElse || (!isOut && !isSavedMessages)) &&
    !!backend.model.message.senderPeerId(message);
  return Boolean(
    isIncomingOrAliasSender ||
    message.viaBotId ||
    storyFromPeerId ||
    guestChatViaFromId ||
    (showNameForVerificationCodes && !replyTo)
  );
}
export function shouldShowSenderNameAboveForward({
  needName,
  message,
  isOut,
  iPostedAsSomeoneElse,
  isRegularSaved,
  isForwardFromChannel,
  chatPeerId
}) {
  if(!needName || !backend.model.message.senderPeerId(message)) {
    return false;
  }
  if(isRegularSaved || isForwardFromChannel || backend.model.peer.specialKind(chatPeerId) === SpecialPeerKind.REPLIES) {
    return false;
  }
  return !isOut || !!iPostedAsSomeoneElse;
}
export function createForwardedHeader({
  title,
  titlePeerId,
  savedFrom,
  postAuthor,
  storyFromPeerId,
  isHidden,
  avatarNode
}) {
  const header = document.createElement('div');
  header.classList.add('forwarded-header');

  const prefix = document.createElement('span');
  prefix.classList.add('forwarded-header-prefix');
  prefix.append(Icon('forward_filled', 'forwarded-header-icon'));

  const label = i18n(storyFromPeerId ? 'ForwardedStoryFrom1' : 'ForwardedFrom', ['']);
  label.classList.add('forwarded-header-label');
  if(label.textContent) {
    label.textContent = label.textContent.trim();
  }
  prefix.append(label);

  const sourceChip = document.createElement('span');
  sourceChip.classList.add('forwarded-header-source');
  if(!avatarNode) {
    sourceChip.classList.add('is-no-avatar');
  }
  if(isHidden) {
    sourceChip.classList.add('is-hidden-source');
  }
  sourceChip.dataset.peerId = '' + (titlePeerId || NULL_PEER_ID);
  if(savedFrom) {
    sourceChip.dataset.savedFrom = savedFrom;
  }

  if(avatarNode) {
    sourceChip.append(avatarNode);
  }
  sourceChip.append(title);

  if(postAuthor) {
    const authorSpan = document.createElement('span');
    authorSpan.classList.add('forwarded-header-author');
    authorSpan.append('· ', wrapEmojiText(postAuthor));
    sourceChip.append(authorSpan);
  }

  header.append(prefix, sourceChip);
  return header;
}
export function makeFullMid(peerId, mid) {
    if(typeof (peerId) === 'object') {
        mid = backend.model.message.id(peerId);
        peerId = peerId.peerId;
    }
    return `${peerId}_${mid}`;
}
export function getBubbleFullMid(bubble) {
    if(!bubble)
        return;
    const mid = bubble.dataset.mid;
    if(mid === undefined)
        return;
    return makeFullMid(bubble.dataset.peerId.toPeerId(), +bubble.dataset.mid);
}
export function splitFullMid(fullMid) {
    const [peerId, mid] = fullMid.split('_');
    return {peerId: peerId.toPeerId(), mid: +mid};
}
export const EMPTY_FULL_MID = makeFullMid(NULL_PEER_ID, 0);
export const SimulatedClickSymbol = Symbol('simulatedClick');
export function appendBubbleTime(bubble, element, callback) {
    var _a;
    ((_a = bubble.timeAppenders) !== null && _a !== void 0 ? _a : (bubble.timeAppenders = [])).unshift({element, callback});
    callback();
}
export function shouldShowUnknownUserPlaceholder(peerSettings) {
    const info = backend.model.peer.unknownSenderInfo(peerSettings);
    return info?.phoneCountry || info?.registrationMonth;
}
export function getResolveAdminLog() {
  return resolveAdminLog;
}
export function addRerenderLogBubblesCallback(callback) {
  rerenderLogBubblesCallbacks?.push(callback);
}
export function removeRerenderLogBubblesCallback(callback) {
  if(!rerenderLogBubblesCallbacks) return;
  rerenderLogBubblesCallbacks = rerenderLogBubblesCallbacks.filter((cb) => cb !== callback);
}

