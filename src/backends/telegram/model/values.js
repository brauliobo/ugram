import getPeerId from '@appManagers/utils/peers/getPeerId';

export const EMPTY_LIST = Object.freeze([]);

export const userPeerId = (userId) => (userId ? userId.toPeerId(false) : undefined);
export const chatPeerId = (chatId) => (chatId ? chatId.toPeerId(true) : undefined);
export const refPeerId = (ref) => (ref ? getPeerId(ref) : undefined);
export const peerRefFromId = (peerId) => {
  if(peerId === undefined || peerId === null) return undefined;
  return peerId.isUser() ? {_: 'peerUser', user_id: peerId.toUserId()} : {_: 'peerChannel', channel_id: peerId.toChatId()};
};
