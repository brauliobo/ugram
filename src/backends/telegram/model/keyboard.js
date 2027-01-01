import {fromAdminRights} from '../rights';
import generateQId from '@appManagers/utils/inlineBots/generateQId';
import resolveEphemeralCommand from '@appManagers/utils/bots/resolveEphemeralCommand';
import {
  InlineQueryPeerKind,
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

const INLINE_QUERY_PEER_KIND_MAP = Object.freeze({
  inlineQueryPeerTypeSameBotPM: InlineQueryPeerKind.SAME_BOT_PM,
  inlineQueryPeerTypePM: InlineQueryPeerKind.PM,
  inlineQueryPeerTypeBotPM: InlineQueryPeerKind.BOT_PM,
  inlineQueryPeerTypeChat: InlineQueryPeerKind.CHAT,
  inlineQueryPeerTypeMegagroup: InlineQueryPeerKind.MEGAGROUP,
  inlineQueryPeerTypeBroadcast: InlineQueryPeerKind.BROADCAST
});

const BUTTON_FIELDS = {
  is_visible:           'visible',
  is_active:            'active',
  is_progress_visible:  'progressVisible',
  has_shine_effect:     'shine',
  icon_custom_emoji_id: 'iconCustomEmojiId',
  text_color:           'textColor',
  color:                'color',
  position:             'position',
  text:                 'text'
};

export default Object.freeze({
  webViewDownload: ({url, file_name}) => ({url, fileName: file_name}),
  webViewButtonPatch: (data) => {
    const patch = {};
    for(const [field, key] of Object.entries(BUTTON_FIELDS)) {
      if(Object.hasOwn(data, field)) patch[key] = data[field];
    }
    return patch;
  },
  markupKind: (markup) => (markup && MARKUP_KIND_MAP[markup._]) || KeyboardMarkupKind.NONE,
  buttonKind: (button) => (button && BUTTON_KIND_MAP[button._]) || KeyboardButtonKind.UNKNOWN,
  requestPeerKind: (peerType) => (peerType && REQUEST_PEER_KIND_MAP[peerType._]) || RequestPeerKind.UNKNOWN,
  inlineQueryPeerKind: (peerType) => (peerType && INLINE_QUERY_PEER_KIND_MAP[peerType._]) || InlineQueryPeerKind.UNKNOWN,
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
  isRequestPeerCreatorOnly: (peerType) => !!peerType?.pFlags?.creator,
  isWebViewResultUrl: (entity) => entity?._ === 'webViewResultUrl',
  isWebViewFullscreen: (result) => !!result?.pFlags?.fullscreen,
  isWebViewSameOrigin: (result) => !!result?.pFlags?.same_origin,
  webViewQueryId: (result) => result?.query_id,
  inlineQueryId: generateQId,
  matchesInlinePeerTypes: (peer, peerTypes, botId) => {
    if(!peer || !peerTypes?.length) return false;
    const available = new Set(peerTypes.map((item) => item?._));
    if(peer._ === 'user') {
      if(peer.id === botId && available.has('inlineQueryPeerTypeSameBotPM')) return true;
      if(peer.pFlags?.bot && available.has('inlineQueryPeerTypeBotPM')) return true;
      return available.has('inlineQueryPeerTypePM');
    }
    if(peer._ === 'chat') return available.has('inlineQueryPeerTypeChat');
    if(peer._ === 'channel') {
      if(peer.pFlags?.broadcast) return available.has('inlineQueryPeerTypeBroadcast');
      if(peer.pFlags?.megagroup) return available.has('inlineQueryPeerTypeChat');
    }
    return false;
  },
  resolveEphemeralCommand: (text, candidates) => resolveEphemeralCommand(text, candidates),
  buttonDetails: (button) => button && {
    buttonId: button.button_id,
    copyText: button.copy_text,
    maxQuantity: button.max_quantity,
    peerType: button.peer_type,
    peerTypes: button.peer_types
  },
  requestPeerRules: (peerType) => peerType && {
    hasUsername: peerType.has_username,
    userAdminRights: fromAdminRights(peerType.user_admin_rights),
    suggestedName: peerType.suggested_name,
    suggestedUsername: peerType.suggested_username
  },
  preparedMessageDetails: (prepared) => prepared && {
    queryId: prepared.query_id,
    peerTypes: prepared.peer_types
  },
  inlineResultDetails: (result) => result && {
    sendMessage: result.send_message
  },
  inlineResultsDetails: (results) => results && {
    queryId: results.query_id,
    switchPm: results.switch_pm,
    switchWebview: results.switch_webview
  },
  inlineSwitchDetails: (item) => item && {
    startParam: item.start_param,
    text: item.text,
    url: item.url
  }
});
