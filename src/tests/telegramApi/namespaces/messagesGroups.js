import {addMembers, canAdminister, canInvite, createGroup, fullFields, group} from '../world/groups';
import {exportInvite, inviteView} from '../world/invites';

const MAX_TITLE = 128;

/** A basic group the requester is in, as `chat_id` methods address it. */
export function basicGroup({world, me, error}, chatId) {
  const chat = world.chats.get(chatId);
  if(chat?.kind !== 'group' || !chat.members.has(me)) {
    throw error('CHAT_ID_INVALID');
  }

  return group(chat);
}

export function chatOf({world, me, error}, peer) {
  const target = world.peerFromInput(me, peer, error);
  return group(world.chats.get(target.chat_id ?? target.channel_id));
}

export function userIdOf({world, me, error}, input) {
  return world.peerFromInput(me, input, error).user_id;
}

export function title({error}, value) {
  if(!value.trim() || value.length > MAX_TITLE) {
    throw error('CHAT_TITLE_EMPTY');
  }

  return value;
}

export const invitedUsers = ({server, me}, {updates, missing}) =>
  ({_: 'messages.invitedUsers', updates: server.updates(me, updates), missing_invitees: missing});

export default {
  'messages.createChat'(params, context) {
    const {world, me, error} = context;
    const userIds = params.users.map((input) => userIdOf(context, input));
    if(!userIds.length) {
      throw error('USERS_TOO_FEW');
    }

    return invitedUsers(context, createGroup(world, me, title(context, params.title), userIds));
  },

  'messages.addChatUser'({chat_id, user_id}, context) {
    const {world, me, error} = context;
    const chat = basicGroup(context, chat_id);
    const userId = userIdOf(context, user_id);
    if(!canInvite(chat, me)) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    if(chat.members.has(userId)) {
      throw error('USER_ALREADY_PARTICIPANT');
    }

    return invitedUsers(context, addMembers(world, chat, me, [userId]));
  },

  'messages.getFullChat'({chat_id}, context) {
    const {world, me} = context;
    const chat = basicGroup(context, chat_id);
    return {
      _: 'messages.chatFull',
      full_chat: fullFields(chat, me),
      chats: [world.chatView(me, chat.id)],
      users: [...chat.members].map((userId) => world.userView(me, userId))
    };
  },

  'messages.exportChatInvite'(params, context) {
    const {world, me, error} = context;
    const chat = chatOf(context, params.peer);
    if(!canAdminister(chat, me, 'invite_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }

    const invite = exportInvite(world, chat, me, {
      permanent: !!params.pFlags?.legacy_revoke_permanent,
      requestNeeded: !!params.pFlags?.request_needed,
      title: params.title,
      expireDate: params.expire_date,
      usageLimit: params.usage_limit
    });
    return inviteView(invite);
  },

  'messages.getExportedChatInvites'({peer, admin_id, pFlags, limit = 50}, context) {
    const {world, me, error} = context;
    const chat = chatOf(context, peer);
    if(!canAdminister(chat, me, 'invite_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const adminId = userIdOf(context, admin_id);
    const revoked = !!pFlags?.revoked;
    const invites = (chat.invites ?? []).filter((invite) => invite.adminId === adminId && !!invite.revoked === revoked);
    const slice = invites.slice(0, limit);
    return {
      _: 'messages.exportedChatInvites',
      count: invites.length,
      invites: slice.map(inviteView),
      users: [...new Set(slice.map((invite) => invite.adminId))].map((id) => world.userView(me, id))
    };
  }
};
