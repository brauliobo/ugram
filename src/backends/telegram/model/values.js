import getPeerId from '@appManagers/utils/peers/getPeerId';

export const EMPTY_LIST = Object.freeze([]);

export const userPeerId = (userId) => (userId ? userId.toPeerId(false) : undefined);
export const chatPeerId = (chatId) => (chatId ? chatId.toPeerId(true) : undefined);
export const refPeerId = (ref) => (ref ? getPeerId(ref) : undefined);
export const amount = (value) => (value === undefined ? undefined : +value);
export const toggled = (value) => (value === undefined ? undefined : value._ === 'boolTrue');
