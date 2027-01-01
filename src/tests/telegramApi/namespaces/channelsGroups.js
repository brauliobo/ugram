import {
  addMembers,
  adminRights,
  canAdminister,
  canInvite,
  canViewParticipants,
  channelParticipant,
  createChannelChat,
  editChannelBanned,
  group,
  isChannel,
  listChannelParticipants,
  toggleParticipantsHidden
} from '../world/groups';
import {invitedUsers, title, userIdOf} from './messagesGroups';

const MAX_ABOUT = 255;

/** A channel or supergroup the requester may address. */
export function channelOf({world, me, error}, input) {
  const chat = group(world.chats.get(world.peerFromInput(me, input, error).channel_id));
  if(!isChannel(chat) || chat.banned.get(me)?.rights.pFlags.view_messages) {
    throw error('CHANNEL_PRIVATE');
  }

  return chat;
}

function participantUsers(world, me, participants) {
  const ids = new Set();
  for(const participant of participants) {
    if(participant.user_id) ids.add(participant.user_id);
    if(participant.peer?.user_id) ids.add(participant.peer.user_id);
    if(participant.promoted_by) ids.add(participant.promoted_by);
    if(participant.inviter_id) ids.add(participant.inviter_id);
    if(participant.kicked_by) ids.add(participant.kicked_by);
  }
  return [...ids].map((id) => world.userView(me, id));
}

export default {
  'channels.createChannel'(params, context) {
    const {world, me, server, error} = context;
    if(params.about.length > MAX_ABOUT) {
      throw error('CHAT_ABOUT_TOO_LONG');
    }

    const {updates} = createChannelChat(world, me, {
      title: title(context, params.title),
      about: params.about,
      broadcast: !!params.pFlags?.broadcast
    });
    return server.updates(me, updates);
  },

  'channels.inviteToChannel'({channel, users}, context) {
    const {world, me, error} = context;
    const chat = channelOf(context, channel);
    const userIds = users.map((input) => userIdOf(context, input));
    if(!canInvite(chat, me)) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    if(userIds.some((userId) => chat.banned.get(userId)?.rights.pFlags.view_messages) && !canAdminister(chat, me, 'ban_users')) {
      throw error('USER_KICKED');
    }

    return invitedUsers(context, addMembers(world, chat, me, userIds));
  },

  'channels.getParticipants'({channel, filter, offset, limit}, context) {
    const {world, me, error} = context;
    const chat = channelOf(context, channel);
    const isRestrictedList = filter?._ === 'channelParticipantsKicked' || filter?._ === 'channelParticipantsBanned';
    if(isRestrictedList ? !adminRights(chat, me) : !canViewParticipants(chat, me)) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const {count, participants} = listChannelParticipants(world, chat, me, filter, offset, limit);
    return {
      _: 'channels.channelParticipants',
      count,
      participants,
      chats: [world.chatView(me, chat.id)],
      users: participantUsers(world, me, participants)
    };
  },

  'channels.getParticipant'({channel, participant}, context) {
    const {world, me, error} = context;
    const chat = channelOf(context, channel);
    const userId = userIdOf(context, participant);
    if(!chat.members.has(userId) && !chat.banned.has(userId)) {
      throw error('USER_NOT_PARTICIPANT');
    }
    const found = channelParticipant(chat, userId, me);
    return {
      _: 'channels.channelParticipant',
      participant: found,
      chats: [world.chatView(me, chat.id)],
      users: participantUsers(world, me, [found])
    };
  },

  'channels.editBanned'({channel, participant, banned_rights}, context) {
    const {world, me, server, error} = context;
    const chat = channelOf(context, channel);
    const userId = userIdOf(context, participant);
    if(!canAdminister(chat, me, 'ban_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    if(userId === chat.creatorId) {
      throw error('USER_CREATOR');
    }
    const targetAdmin = adminRights(chat, userId);
    if(targetAdmin && me !== chat.creatorId && chat.roles.get(userId)?.promotedBy !== me) {
      throw error('USER_ADMIN_INVALID');
    }
    return server.updates(me, editChannelBanned(world, chat, me, userId, banned_rights));
  },

  'channels.toggleParticipantsHidden'({channel, enabled}, context) {
    const {world, me, server, error} = context;
    const chat = channelOf(context, channel);
    if(!canAdminister(chat, me, 'change_info')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    if(!!chat.participantsHidden === !!enabled) {
      throw error('CHAT_NOT_MODIFIED');
    }
    return server.updates(me, toggleParticipantsHidden(world, chat, enabled));
  },

  'channels.getChannelRecommendations'({channel}, context) {
    if(channel && channel._ !== 'inputChannelEmpty') {
      channelOf(context, channel);
    }
    return {_: 'messages.chats', chats: []};
  }
};
