import {
  InlineResultKind,
  KeyboardButtonKind,
  KeyboardMarkupKind,
  RequestPeerKind
} from '@backend/model/kinds.js';

const MARKUP_KIND_MAP = Object.freeze({
  replyInlineMarkup: KeyboardMarkupKind.INLINE,
  replyKeyboardMarkup: KeyboardMarkupKind.REPLY,
  replyKeyboardForceReply: KeyboardMarkupKind.FORCE_REPLY,
  replyKeyboardHide: KeyboardMarkupKind.HIDE
});

const BUTTON_KIND_MAP = Object.freeze({
  keyboardButtonCallback: KeyboardButtonKind.CALLBACK,
  keyboardButtonUrl: KeyboardButtonKind.URL,
  keyboardButtonUrlAuth: KeyboardButtonKind.URL_AUTH,
  keyboardButtonSwitchInline: KeyboardButtonKind.SWITCH_INLINE,
  keyboardButtonGame: KeyboardButtonKind.GAME,
  keyboardButtonBuy: KeyboardButtonKind.BUY,
  keyboardButtonWebView: KeyboardButtonKind.WEB_VIEW,
  keyboardButtonSimpleWebView: KeyboardButtonKind.SIMPLE_WEB_VIEW,
  keyboardButtonRequestPhone: KeyboardButtonKind.REQUEST_PHONE,
  keyboardButtonRequestPeer: KeyboardButtonKind.REQUEST_PEER,
  keyboardButtonCopy: KeyboardButtonKind.COPY,
  keyboardButton: KeyboardButtonKind.TEXT
});

const REQUEST_PEER_KIND_MAP = Object.freeze({
  requestPeerTypeUser: RequestPeerKind.USER,
  requestPeerTypeChat: RequestPeerKind.GROUP,
  requestPeerTypeBroadcast: RequestPeerKind.BROADCAST,
  requestPeerTypeCreateBot: RequestPeerKind.CREATE_BOT
});

const INLINE_RESULT_KIND_MAP = Object.freeze({
  botInlineResult: InlineResultKind.ARTICLE,
  botInlineMediaResult: InlineResultKind.MEDIA
});

export default Object.freeze({
  markupKind: (markup) => (markup && MARKUP_KIND_MAP[markup._]) || KeyboardMarkupKind.NONE,
  buttonKind: (button) => (button && BUTTON_KIND_MAP[button._]) || KeyboardButtonKind.UNKNOWN,
  requestPeerKind: (peerType) => (peerType && REQUEST_PEER_KIND_MAP[peerType._]) || RequestPeerKind.UNKNOWN,
  inlineResultKind: (result) => (result && INLINE_RESULT_KIND_MAP[result._]) || InlineResultKind.UNKNOWN,
  isHidden: (markup) => !!markup?.pFlags?.hidden,
  isUsed: (markup) => !!markup?.pFlags?.used,
  isButtonSamePeer: (button) => !!button?.pFlags?.same_peer,
  isButtonDanger: (button) => !!button?.style?.pFlags?.bg_danger,
  isButtonPrimary: (button) => !!button?.style?.pFlags?.bg_primary,
  isButtonSuccess: (button) => !!button?.style?.pFlags?.bg_success,
  isCallbackAlert: (answer) => !!answer?.pFlags?.alert,
  isInlineGallery: (results) => !!results?.pFlags?.gallery,
  isInlineSwitchPm: (entity) => entity?._ === 'inlineBotSwitchPM',
  isBotMenuButton: (entity) => entity?._ === 'botMenuButton',
  isRequestPeerBotParticipant: (peerType) => !!peerType?.pFlags?.bot_participant,
  isWebViewResultUrl: (entity) => entity?._ === 'webViewResultUrl',
  isWebViewFullscreen: (result) => !!result?.pFlags?.fullscreen,
  isWebViewSameOrigin: (result) => !!result?.pFlags?.same_origin
});
