import {adminRights, canAdminister, fullFields, role} from '../world/groups';
import {peerUser} from '../world/entities';
import {groupCallsOf} from '../world/groupCalls';
import {channelOf} from './channelsGroups';

export default {
  'channels.getParticipants'({channel, filter, offset = 0, limit = 100}, context) {
    const {world, me} = context;
    const chat = channelOf(context, channel);
    const list = [...chat.members].map((userId) => {
      const rights = adminRights(chat, userId);
      if(userId === chat.creatorId) {
        return {_: 'channelParticipantCreator', pFlags: {}, user_id: userId, admin_rights: rights};
      }
      if(rights) {
        const info = role(chat, userId);
        return {_: 'channelParticipantAdmin', pFlags: {can_edit: true, ...(userId === me && {self: true})}, user_id: userId, inviter_id: info.inviterId, promoted_by: chat.creatorId, date: info.date, admin_rights: rights};
      }
      if(filter._ === 'channelParticipantsAdmins') {
        return;
      }
      const info = role(chat, userId);
      return {_: userId === me ? 'channelParticipantSelf' : 'channelParticipant', pFlags: {}, user_id: userId, inviter_id: info.inviterId, date: info.date};
    }).filter(Boolean);
    const participants = list.slice(offset, offset + limit);
    return {_: 'channels.channelParticipants', count: list.length, participants, chats: [], users: participants.map((p) => world.userView(me, p.user_id))};
  },
  'channels.getChannels'({id}, context) {
    const {world, me} = context;
    return {_: 'messages.chats', chats: id.map((input) => world.chatView(me, channelOf(context, input).id))};
  },

  'channels.getChannelRecommendations'({channel}, context) {
    channelOf(context, channel);
    return {_: 'messages.chats', chats: []};
  },

  'channels.getFullChannel'({channel}, context) {
    const {world, me} = context;
    const chat = channelOf(context, channel);
    const fullChat = fullFields(chat, me);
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
  },

  'channels.editBanned'({channel, participant, banned_rights}, context) {
    const {server, world, me, error} = context;
    const chat = channelOf(context, channel);
    if(!canAdminister(chat, me, 'ban_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const target = world.peerFromInput(me, participant, error);
    const updates = [];
    if(target.user_id) {
      if(banned_rights?.pFlags?.view_messages) {
        chat.banned.set(target.user_id, {rights: banned_rights, bannedBy: me, date: world.now});
        chat.members.delete(target.user_id);
        chat.roles.delete(target.user_id);
        if(chat.call && !chat.call.discarded) {
          const {updatesFor} = groupCallsOf(server).leave(chat.call, peerUser(target.user_id));
          updates.push(...updatesFor(me));
        }
      } else {
        chat.banned.delete(target.user_id);
      }
      ++chat.version;
    }
    if(!updates.length) {
      updates.push({_: 'updateChannel', channel_id: chat.id});
    }
    return server.updates(me, updates);
  },

  'channels.getParticipants'({channel, filter, offset, limit}, context) {
    const {world, me} = context;
    const chat = channelOf(context, channel);
    let userIds = [...chat.members];
    if(filter?._ === 'channelParticipantsAdmins') {
      userIds = userIds.filter((id) => id === chat.creatorId || adminRights(chat, id));
    } else if(filter?._ === 'channelParticipantsBots') {
      userIds = userIds.filter((id) => world.users.get(id)?.bot);
    } else if(filter?._ === 'channelParticipantsSearch' && filter.q) {
      const q = filter.q.toLowerCase();
      userIds = userIds.filter((id) => (world.users.get(id)?.firstName || '').toLowerCase().includes(q));
    }
    const page = userIds.slice(offset, offset + limit);
    const participants = page.map((userId) => {
      const {inviterId, date, rank} = role(chat, userId);
      const admin = adminRights(chat, userId);
      if(userId === chat.creatorId) {
        return {_: 'channelParticipantCreator', pFlags: {}, user_id: userId, admin_rights: admin, ...(rank && {rank})};
      }
      if(admin) {
        return {
          _: 'channelParticipantAdmin',
          pFlags: {...(userId === me && {self: true}), can_edit: true},
          user_id: userId,
          ...(userId === me && {inviter_id: inviterId}),
          promoted_by: chat.creatorId,
          date,
          admin_rights: admin,
          ...(rank && {rank})
        };
      }
      if(userId === me) {
        return {_: 'channelParticipantSelf', pFlags: {}, user_id: userId, inviter_id: inviterId, date, ...(rank && {rank})};
      }
      return {_: 'channelParticipant', pFlags: {}, user_id: userId, date, ...(rank && {rank})};
    });
    return {
      _: 'channels.channelParticipants',
      count: userIds.length,
      participants,
      chats: [],
      users: page.map((id) => world.userView(me, id))
    };
  }
};
