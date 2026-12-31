import backend from '@backend';
import apiManagerProxy from '@lib/apiManagerProxy';
import {ChatType} from '@components/chat/chatType';

export const MAX_CACHED_CHATS = 8;

export const INACCESSIBLE_CHANNEL_ERROR_TYPES = new Set([
  'CHANNEL_PRIVATE',
  'CHANNEL_INVALID',
  'USER_BANNED_IN_CHANNEL',
  'CHAT_FORBIDDEN',
  'CHANNEL_PUBLIC_GROUP_NA',
  'ACCESS_DENIED'
]);

export const DISCUSSION_OPEN_ERROR_TYPES = new Set([
  ...INACCESSIBLE_CHANNEL_ERROR_TYPES,
  'MSG_ID_INVALID'
]);

export const POSITION_TRACKED_CHAT_TYPES = new Set([
  ChatType.Chat,
  ChatType.Discussion,
  ChatType.Saved
]);

export var APP_TABS;
(function(APP_TABS) {
  APP_TABS[APP_TABS['CHATLIST'] = 0] = 'CHATLIST';
  APP_TABS[APP_TABS['CHAT'] = 1] = 'CHAT';
  APP_TABS[APP_TABS['PROFILE'] = 2] = 'PROFILE';
})(APP_TABS || (APP_TABS = {}));

export function isChatPeerId(peerId) {
  return typeof peerId?.isAnyChat === 'function' ? peerId.isAnyChat() : peerId < 0;
}

export function getCachedChatPeer(peerId) {
  if(!peerId || !isChatPeerId(peerId)) {
    return undefined;
  }
  const chatId = typeof peerId.toChatId === 'function' ? peerId.toChatId() : Math.abs(peerId);
  return apiManagerProxy.getChat?.(chatId) || apiManagerProxy.getPeer?.(peerId);
}

export function isInaccessibleChatError(err, includeMsgIdInvalid = false) {
  const type = err?.type;
  if(!type) {
    return false;
  }
  return (includeMsgIdInvalid ? DISCUSSION_OPEN_ERROR_TYPES : INACCESSIBLE_CHANNEL_ERROR_TYPES).has(type);
}

export function isPeerForbidden(peerId) {
  const chat = getCachedChatPeer(peerId);
  return backend.model.peer.isForbidden(chat) && !backend.model.peer.isCommunity(chat);
}

export function getInaccessibleChatLangKey(peerId, isDiscussion = false) {
  if(!isDiscussion && peerId) {
    const chat = getCachedChatPeer(peerId);
    if(backend.model.peer.isBroadcast(chat) && !backend.model.peer.isForbidden(chat)) {
      return 'Community.ChannelNotAccessible';
    }
  }
  return 'Community.GroupNotAccessible';
}

export function isDataTransferFiles(dataTransfer) {
  if(!dataTransfer?.types) {
    return false;
  }
  const types = dataTransfer.types;
  return types.contains ? types.contains('Files') : types.indexOf('Files') >= 0;
}
