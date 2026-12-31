const channelOf = ({world, me, error}, input) => world.chats.get(world.peerFromInput(me, input, error).channel_id);

export default {
  'channels.getChannels'({id}, context) {
    const {world, me} = context;
    return {_: 'messages.chats', chats: id.map((input) => world.chatView(me, channelOf(context, input).id))};
  },

  'channels.getFullChannel'({channel}, context) {
    const {world, me} = context;
    const chat = channelOf(context, channel);
    const state = world.dialogState(me, chat.peer);
    return {
      _: 'messages.chatFull',
      full_chat: {
        _: 'channelFull',
        pFlags: {},
        id: chat.id,
        about: '',
        participants_count: chat.members.size,
        read_inbox_max_id: state.readInbox,
        read_outbox_max_id: state.readOutbox,
        unread_count: world.unread(me, chat.peer).length,
        chat_photo: {_: 'photoEmpty', id: 0},
        notify_settings: {_: 'peerNotifySettings', pFlags: {}},
        bot_info: [],
        pts: chat.pts
      },
      chats: [world.chatView(me, chat.id)],
      users: []
    };
  },

  'channels.getMessages'({channel, id}, context) {
    const {world, me} = context;
    const chat = channelOf(context, channel);
    const messages = chat.messages
    .filter((message) => id.some((input) => input.id === message.id))
    .map((message) => world.messageView(me, message));
    return {_: 'messages.channelMessages', pFlags: {}, pts: chat.pts, count: messages.length, messages, topics: [], ...world.peersIn(me, chat.peer, messages)};
  },

  'channels.readHistory'({channel, max_id}, context) {
    context.world.read(context.me, channelOf(context, channel).peer, max_id);
    return true;
  },

  'channels.deleteMessages'({channel, id}, context) {
    const {pts, ptsCount} = context.world.deleteFromChannel(channelOf(context, channel).id, id);
    return {_: 'messages.affectedMessages', pts, pts_count: ptsCount};
  }
};
