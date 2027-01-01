export default {
  'messages.getChats'({id}, {world, me}) {
    const chats = id.map((chatId) => world.chatView(me, chatId));
    return {_: 'messages.chats', chats};
  },

  'channels.getLeftChannels'({offset}, {request, world, me}) {
    if(!request.takeoutId) throw new Error('Former chats require an export session');
    const left = [...world.chats.values()].filter((chat) =>
      world.isChannel(chat.peer) && !chat.members.has(me) && chat.messages.some((message) => message.fromId === me));
    const chats = left.slice(offset, offset + 100).map((chat) => world.chatView(me, chat.id));
    return {_: 'messages.chatsSlice', count: left.length, chats};
  },

  'account.initTakeoutSession'(params, {session, server}) {
    if(session.takeout) throw new Error('Takeout session already active');
    const id = ++server.lastTakeoutId;
    session.takeout = {id, params};
    return {_: 'account.takeout', id};
  },

  'messages.getSplitRanges'(params, {request}) {
    if(!request.takeoutId) throw new Error('Ranges must identify the takeout session');
    return [{_: 'messageRange', min_id: 1, max_id: 2147483647}];
  },

  'account.finishTakeoutSession'(params, {session, request}) {
    if(!request.takeoutId) throw new Error('Finish must identify the takeout session');
    delete session.takeout;
    return true;
  }
};
