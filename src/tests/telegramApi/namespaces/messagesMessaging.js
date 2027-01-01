import {adminRights, group, role} from '../world/groups';
import {channelOf} from './channelsGroups';
import {pinMessage, unpinAllMessages} from '../world/pins';

function peerOf({world, me, error}, input) {
  return world.peerFromInput(me, input, error);
}

function channelParticipantView(chat, userId, me) {
  const {inviterId, date, rank, adminRights: rights} = role(chat, userId);
  if(userId === chat.creatorId) {
    return {
      _: 'channelParticipantCreator',
      pFlags: {},
      user_id: userId,
      admin_rights: adminRights(chat, userId),
      ...(rank && {rank})
    };
  }
  if(rights) {
    return {
      _: 'channelParticipantAdmin',
      pFlags: {...(userId === me && {self: true})},
      user_id: userId,
      ...(userId === me && {inviter_id: inviterId}),
      promoted_by: chat.creatorId,
      date,
      admin_rights: rights,
      ...(rank && {rank})
    };
  }
  if(userId === me) {
    return {
      _: 'channelParticipantSelf',
      pFlags: {},
      user_id: userId,
      inviter_id: inviterId,
      date,
      ...(rank && {rank})
    };
  }
  return {
    _: 'channelParticipant',
    pFlags: {},
    user_id: userId,
    date,
    ...(rank && {rank})
  };
}

export default {
  'channels.getParticipants'({channel, filter, offset = 0, limit = 100}, context) {
    const {world, me} = context;
    const chat = group(channelOf(context, channel));
    let ids = [...chat.members];
    if(filter?._ === 'channelParticipantsAdmins') {
      ids = ids.filter((userId) => !!adminRights(chat, userId));
    } else if(filter?._ === 'channelParticipantsBots') {
      ids = ids.filter((userId) => !!world.users.get(userId)?.bot);
    } else if(filter?._ === 'channelParticipantsSearch' && filter.q) {
      const q = filter.q.toLowerCase();
      ids = ids.filter((userId) => {
        const u = world.users.get(userId);
        return u && `${u.firstName} ${u.lastName ?? ''} ${u.username ?? ''}`.toLowerCase().includes(q);
      });
    }
    const page = ids.slice(offset, offset + limit);
    return {
      _: 'channels.channelParticipants',
      count: ids.length,
      participants: page.map((userId) => channelParticipantView(chat, userId, me)),
      chats: [world.chatView(me, chat.id)],
      users: page.map((userId) => world.userView(me, userId))
    };
  },
  'messages.getOnlines'({peer}, context) {
    const target = peerOf(context, peer);
    const chat = context.world.isChannel(target) ? context.world.chats.get(target.channel_id) : undefined;
    return {_: 'chatOnlines', onlines: chat ? chat.members.size : 1};
  },

  'messages.hidePeerSettingsBar'({peer}, context) {
    peerOf(context, peer);
    return true;
  },

  'messages.getMessageEditData'({peer, id}, context) {
    const target = peerOf(context, peer);
    const message = context.world.message(context.me, target, id);
    if(!message) {
      throw context.error('MESSAGE_ID_INVALID');
    }
    return {
      _: 'messages.messageEditData',
      pFlags: {...(message.media && {caption: true})}
    };
  },

  'messages.updatePinnedMessage'({peer, id, pFlags}, context) {
    const {world, me, server, error} = context;
    const target = peerOf(context, peer);
    const updates = pinMessage(world, me, target, id, {
      unpin: !!pFlags?.unpin,
      pmOneside: !!pFlags?.pm_oneside,
      error
    });
    return server.updates(me, updates);
  },

  'messages.unpinAllMessages'({peer, top_msg_id}, context) {
    const {world, me} = context;
    const target = peerOf(context, peer);
    const {pts, ptsCount} = unpinAllMessages(world, me, target, {topMsgId: top_msg_id});
    return {_: 'messages.affectedHistory', pts, pts_count: ptsCount, offset: 0};
  }
};
