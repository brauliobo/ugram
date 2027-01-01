import {addMembers, canAdminister, canInvite, createChannelChat, group, isChannel} from '../world/groups';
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
  }
};
