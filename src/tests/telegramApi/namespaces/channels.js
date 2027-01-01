import {adminRights, canAdminister, fullFields} from '../world/groups';
import {deleteChannelMessages} from '../world/adminLog';
import {channelOf} from './channelsGroups';

export default {
  'channels.getChannels'({id}, context) {
    const {world, me} = context;
    return {_: 'messages.chats', chats: id.map((input) => world.chatView(me, channelOf(context, input).id))};
  },

  'channels.getChannelRecommendations'({channel}, context) {
    if(!channel || channel._ === 'inputChannelEmpty') {
      return {_: 'messages.chats', chats: []};
    }
    const chat = channelOf(context, channel);
    const chats = (chat.recommendations || []).map((rec) => context.world.chatView(context.me, rec.id));
    return {_: 'messages.chats', chats};
  },

  'channels.setMainProfileTab'({channel, tab}, context) {
    const chat = channelOf(context, channel);
    if(!canAdminister(chat, context.me, 'change_info')) {
      throw context.error('CHAT_ADMIN_REQUIRED');
    }
    chat.mainTab = tab;
    ++chat.version;
    return true;
  },

  'channels.getFullChannel'({channel}, context) {
    const {world, me} = context;
    const chat = channelOf(context, channel);
    const fullChat = fullFields(chat, me, world);
    if(chat.kind === 'community') {
      const linked = world.peersIn(me, fullChat.linked_peers || []);
      return {
        _: 'messages.chatFull',
        full_chat: fullChat,
        chats: [world.chatView(me, chat.id), ...linked.chats],
        users: linked.users
      };
    }
    const state = world.dialogState(me, chat.peer);
    return {
      _: 'messages.chatFull',
      full_chat: {
        ...fullChat,
        read_inbox_max_id: state.readInbox,
        read_outbox_max_id: state.readOutbox,
        unread_count: world.unread(me, chat.peer).length
      },
      chats: [world.chatView(me, chat.id)],
      users: fullChat.bot_info.map((info) => world.userView(me, info.user_id))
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
    const {world, me} = context;
    const chat = channelOf(context, channel);
    const {pts, ptsCount} = deleteChannelMessages(world, chat, me, id);
    return {_: 'messages.affectedMessages', pts, pts_count: ptsCount};
  },

  'channels.updateEmojiStatus'({channel, emoji_status}, context) {
    const {world, me, server} = context;
    const chat = channelOf(context, channel);
    chat.emojiStatus = emoji_status;
    return server.updates(me, [{_: 'updateChannel', channel_id: chat.id}]);
  },

  'channels.deleteHistory'({channel, max_id}, context) {
    const {server, world, me, error} = context;
    const chat = channelOf(context, channel);
    if(!adminRights(chat, me)?.pFlags?.delete_messages) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const ids = chat.messages.filter((m) => !max_id || m.id <= max_id).map((m) => m.id);
    const {pts, ptsCount} = ids.length ? world.deleteFromChannel(chat.id, ids) : {pts: chat.pts, ptsCount: 0};
    return server.updates(me, [{_: 'updateDeleteChannelMessages', channel_id: chat.id, messages: ids, pts, pts_count: ptsCount}]);
  },

  'channels.reportSpam'({channel, participant, id}, context) {
    const {world, me, error} = context;
    const chat = channelOf(context, channel);
    const target = world.peerFromInput(me, participant, error);
    if(!canAdminister(chat, me, 'delete_messages')) throw error('CHAT_ADMIN_REQUIRED');
    world.account(me).reports.push({peer: chat.peer, participant: target, id, reason: 'spam'});
    return true;
  }
};
