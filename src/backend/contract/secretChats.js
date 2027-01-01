import {defineDomainContract, command, query} from './declare';

export const secretChatsContract = defineDomainContract({
  domain: 'secretChats',
  methods: {
    getChat: query({feature: 'secretChats'}),
    start: command({feature: 'secretChats'}),
    accept: command({feature: 'secretChats'}),
    getFile: query({feature: 'secretChats'}),
    setTimer: command({feature: 'secretChats'}),
    deleteMessage: command({feature: 'secretChats'}),
    send: command({feature: 'secretChats'}),
    markRead: command({feature: 'secretChats'}),
    setTyping: command({feature: 'secretChats'}),
    remove: command({feature: 'secretChats'})
  }
});
