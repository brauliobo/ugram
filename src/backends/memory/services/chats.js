import {ParticipantRole, ParticipantsFilterKind} from '@backend/model';
import {BACKEND_EVENTS} from '@backend/contract/events';
import {buildService} from './helpers';
import {makeMemoryChat, makeMemoryParticipant} from '../entities';
import {memoryPeerModel} from '../model/core';

export function createMemoryChatsService(store, events) {
  const getChat = (chatId) => store.chats.get(Math.abs(Number(chatId)));

  const addMembers = ({peerId, memberIds}) => {
    const members = store.members.get(peerId);
    const chat = store.getPeer(peerId);
    const before = members.size;
    const missing = [];
    for(const id of memberIds) {
      if(!store.users.has(id)) {
        missing.push({peerId: id, premiumRequiredForPm: false, premiumWouldAllowInvite: false});
      } else if(!members.has(id)) {
        const self = id === store.myId;
        const role = self && chat.flags.creator ? ParticipantRole.CREATOR : ParticipantRole.MEMBER;
        members.set(id, makeMemoryParticipant({peerId: id, role, flags: {self}}));
      }
    }
    if(members.size !== before) {
      store.putChat({...chat, memberCount: chat.memberCount + members.size - before});
      events.dispatch(BACKEND_EVENTS.CHAT_UPDATE, chat.id);
    }
    return missing;
  };

  return buildService({
    getParticipant: (peerId, memberPeerId) => {
      const participant = store.members.get(peerId).get(memberPeerId);
      if(!participant) throw new Error('Not a member');
      return participant;
    },
    getParticipants: ({peerId, filter, offset = 0, limit = 200}) => {
      const query = filter?.query?.trim().toLowerCase();
      const matches = [...store.members.get(peerId).values()].filter((member) => {
        const user = store.getPeer(member.peerId);
        if(query && ![user.firstName, user.lastName, user.handle].some((text) => text.toLowerCase().includes(query))) {
          return false;
        }
        switch(filter?.filterKind) {
          case ParticipantsFilterKind.ADMINS:
            return member.role === ParticipantRole.ADMIN || member.role === ParticipantRole.CREATOR;
          case ParticipantsFilterKind.CONTACTS:
            return user.flags.contact;
          case ParticipantsFilterKind.BOTS:
            return user.flags.bot;
          case ParticipantsFilterKind.BANNED:
          case ParticipantsFilterKind.KICKED:
            return false;
          default:
            return true;
        }
      });
      return {participants: matches.slice(offset, offset + limit), count: matches.length};
    },
    getOnlineCount: (peerId) => [...store.members.get(peerId).keys()]
      .filter((id) => store.getPeer(id)?.status === 'online').length,
    addMembers,
    create: ({title, memberIds}) => {
      const chatId = Math.max(0, ...store.chats.keys()) + 1;
      const peerId = -chatId;
      store.putChat({id: chatId, title, flags: {creator: true}});
      const missingInvitees = addMembers({peerId, memberIds: [store.myId, ...memberIds]});
      store.ensureDialog(peerId);
      return {peerId, missingInvitees};
    },
    leave: (peerId) => {
      const chat = store.getPeer(peerId);
      const removed = store.members.get(peerId).delete(store.myId);
      store.putChat({...chat, memberCount: chat.memberCount - Number(removed), flags: {...chat.flags, left: true, creator: false}});
      events.dispatch(BACKEND_EVENTS.CHAT_UPDATE, chat.id);
      const dialog = store.dropDialog(peerId);
      if(dialog) events.dispatch(BACKEND_EVENTS.DIALOG_DROP, dialog);
    },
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
  });
}
