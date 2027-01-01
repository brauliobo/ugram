import {BACKEND_EVENTS} from '@backend/contract/events';
import {buildService} from './helpers';
import {makeMemoryChat, makeMemoryParticipant} from '../entities';
import {memoryPeerModel} from '../model/core';

export function createMemoryChatsService(store, events, context) {
  const getChat = (chatId) => store.chats.get(Math.abs(Number(chatId)));

  return buildService('chats', context, {
    addMembers: ({peerId, memberIds}) => {
      const members = store.members.get(peerId);
      const chat = store.getPeer(peerId);
      const before = members.size;
      const missing = [];
      for(const id of memberIds) {
        if(!store.users.has(id)) {
          missing.push({peerId: id, premiumRequiredForPm: false, premiumWouldAllowInvite: false});
        } else if(!members.has(id)) {
          members.set(id, makeMemoryParticipant({peerId: id, flags: {self: id === store.myId}}));
        }
      }
      if(members.size !== before) {
        store.putChat({...chat, memberCount: chat.memberCount + members.size - before});
        events.dispatch(BACKEND_EVENTS.CHAT_UPDATE, chat.id);
      }
      return missing;
    },
    getChat,
    hasChat: (chatId) => store.chats.has(Math.abs(Number(chatId))),
    isBroadcast: (chatId) => memoryPeerModel.isBroadcast(getChat(chatId)),
    isChannel: (chatId) => memoryPeerModel.isChannel(getChat(chatId)),
    isForum: (chatId) => Boolean(getChat(chatId)?.flags.forum),
    isMonoforum: () => false,
    isPublic: (chatId) => Boolean(getChat(chatId)?.handle),
    hasRights: (chatId) => Boolean(getChat(chatId)?.flags?.creator),
    editTitle: (chatId, title) => {
      const existing = getChat(chatId);
      if(!existing) throw new Error(`Memory chat ${chatId} not found`);
      const updated = makeMemoryChat({
        id: existing.id,
        title,
        handle: existing.handle,
        kind: memoryPeerModel.isChannel(existing) ? 'channel' : 'group',
        memberCount: existing.memberCount,
        avatar: existing.avatar,
        colorIndex: existing.colorIndex,
        about: existing.about,
        flags: existing.flags
      });
      store.putChat(updated);
      events.dispatch(BACKEND_EVENTS.CHAT_UPDATE, updated.id);
      events.dispatch(BACKEND_EVENTS.PEER_TITLE_EDIT, {peerId: -updated.id});
      return updated;
    }
  }, {
    peekChat: (chatId) => getChat(chatId)
  });
}
