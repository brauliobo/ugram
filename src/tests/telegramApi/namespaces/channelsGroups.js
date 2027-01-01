import {deleteChannelMessages, queryAdminLogs} from '../world/adminLog';
import {
  addMembers,
  adminRights,
  assertChannelLimit,
  canAdminister,
  canInvite,
  canViewParticipants,
  channelParticipant,
  createChannelChat,
  deactivateCollectibleUsernames,
  editChannelAdmin,
  editChannelBanned,
  editChatPhoto,
  editChatTitle,
  findUsernameOwner,
  group,
  isChannel,
  isValidUsername,
  listChannelParticipants,
  reorderCollectibleUsernames,
  setBoostsToUnblock,
  setChannelUsername,
  toggleAntiSpam,
  toggleCollectibleUsername,
  toggleJoinRequest,
  toggleParticipantsHidden,
  togglePreHistoryHidden,
  toggleSignatures,
  toggleSlowMode,
  updatePaidMessagesPrice
} from '../world/groups';
import {peerUser} from '../world/entities';
import {groupCallsOf} from '../world/groupCalls';
import {
  addJoinRequest,
  pendingRequestsUpdate
} from '../world/invites';
import {invitedUsers, title, userIdOf} from './messagesGroups';

const MAX_ABOUT = 255;

/** A channel or supergroup the requester may address. */
export function channelOf({world, me, error}, input) {
  const chat = group(world.chats.get(world.peerFromInput(me, input, error).channel_id));
  if(!isChannel(chat) || chat.deleted || chat.banned.get(me)?.rights.pFlags.view_messages) {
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
    const updates = editChannelBanned(world, chat, me, userId, banned_rights);
    if(banned_rights?.pFlags?.view_messages && chat.call && !chat.call.discarded) {
      const {updatesFor} = groupCallsOf(server).leave(chat.call, peerUser(userId));
      updates.push(...updatesFor(me));
    }
    return server.updates(me, updates);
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

  'channels.editAdmin'({channel, user_id, admin_rights, rank}, context) {
    const {world, me, server, error} = context;
    const chat = channelOf(context, channel);
    const userId = userIdOf(context, user_id);
    if(!canAdminister(chat, me, 'add_admins')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    if(userId === chat.creatorId) {
      throw error('USER_CREATOR');
    }
    const targetAdmin = adminRights(chat, userId);
    if(targetAdmin && me !== chat.creatorId && chat.roles.get(userId)?.promotedBy !== me) {
      throw error('RIGHT_FORBIDDEN');
    }
    const myRights = adminRights(chat, me);
    for(const flag of Object.keys(admin_rights?.pFlags || {})) {
      if(admin_rights.pFlags[flag] && me !== chat.creatorId && !myRights?.pFlags?.[flag]) {
        throw error('RIGHT_FORBIDDEN');
      }
    }
    return server.updates(me, editChannelAdmin(world, chat, me, userId, admin_rights, rank));
  },

  'channels.toggleSlowMode'({channel, seconds}, context) {
    const {world, me, server, error} = context;
    const chat = channelOf(context, channel);
    if(!canAdminister(chat, me, 'ban_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    return server.updates(me, toggleSlowMode(world, chat, seconds));
  },

  'channels.toggleAntiSpam'({channel, enabled}, context) {
    const {world, me, server, error} = context;
    const chat = channelOf(context, channel);
    if(!canAdminister(chat, me, 'delete_messages')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    return server.updates(me, toggleAntiSpam(world, chat, enabled));
  },

  'channels.setBoostsToUnblockRestrictions'({channel, boosts}, context) {
    const {world, me, server, error} = context;
    const chat = channelOf(context, channel);
    if(!canAdminister(chat, me, 'ban_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    return server.updates(me, setBoostsToUnblock(world, chat, boosts));
  },

  'channels.updatePaidMessagesPrice'({pFlags, channel, send_paid_messages_stars}, context) {
    const {world, me, server, error} = context;
    const chat = channelOf(context, channel);
    if(me !== chat.creatorId && !canAdminister(chat, me, 'change_info')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    return server.updates(me, updatePaidMessagesPrice(world, chat, send_paid_messages_stars, pFlags?.broadcast_messages_allowed));
  },

  'channels.editTitle'({channel, title: nextTitle}, context) {
    const {world, me, server, error} = context;
    const chat = channelOf(context, channel);
    if(!canAdminister(chat, me, 'change_info')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const valid = title(context, nextTitle);
    if(chat.title === valid) {
      throw error('CHAT_NOT_MODIFIED');
    }
    return server.updates(me, editChatTitle(world, chat, me, valid));
  },

  'channels.editPhoto'({channel, photo}, context) {
    const {world, me, server, error} = context;
    const chat = channelOf(context, channel);
    if(!canAdminister(chat, me, 'change_info')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    return server.updates(me, editChatPhoto(world, chat, me, photo, error));
  },

  'channels.checkUsername'({channel, username}, context) {
    const {world, error} = context;
    const chat = channel && channel._ !== 'inputChannelEmpty' ? channelOf(context, channel) : undefined;
    if(!isValidUsername(username)) {
      throw error('USERNAME_INVALID');
    }
    const owner = findUsernameOwner(world, username);
    if(owner && owner !== chat) {
      throw error('USERNAME_OCCUPIED');
    }
    return true;
  },

  'channels.updateUsername'({channel, username}, context) {
    const {world, me, error} = context;
    const chat = channelOf(context, channel);
    if(me !== chat.creatorId) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    if(!username) {
      return setChannelUsername(world, chat, '');
    }
    if(!isValidUsername(username)) {
      throw error('USERNAME_INVALID');
    }
    const owner = findUsernameOwner(world, username);
    if(owner && owner !== chat) {
      throw error('USERNAME_OCCUPIED');
    }
    if(world.maxPublicChannels !== undefined) {
      const publicCount = [...world.chats.values()].filter((c) => c.creatorId === me && c.id !== chat.id && c.username).length;
      if(publicCount >= world.maxPublicChannels) {
        throw error('CHANNELS_ADMIN_PUBLIC_TOO_MUCH');
      }
    }
    return setChannelUsername(world, chat, username);
  },

  'channels.toggleUsername'({channel, username, active}, context) {
    const {world, me, error} = context;
    const chat = channelOf(context, channel);
    if(me !== chat.creatorId) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    if(!toggleCollectibleUsername(world, chat, username, active)) {
      throw error('USERNAME_NOT_OCCUPIED');
    }
    return true;
  },

  'channels.reorderUsernames'({channel, order}, context) {
    const {world, me, error} = context;
    const chat = channelOf(context, channel);
    if(me !== chat.creatorId) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    return reorderCollectibleUsernames(world, chat, order);
  },

  'channels.deactivateAllUsernames'({channel}, context) {
    const {world, me, error} = context;
    const chat = channelOf(context, channel);
    if(me !== chat.creatorId) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    return deactivateCollectibleUsernames(world, chat);
  },

  'channels.getAdminedPublicChannels'({pFlags}, context) {
    const {world, me} = context;
    const chats = pFlags?.check_limit && world.maxPublicChannels !== undefined ?
      [...world.chats.values()].filter((c) => c.creatorId === me && c.username).map((c) => world.chatView(me, c.id)) :
      [...world.chats.values()].filter((c) => (c.creatorId === me || adminRights(c, me)) && (c.username || pFlags?.for_personal)).map((c) => world.chatView(me, c.id));
    return {_: 'messages.chats', chats};
  },

  'channels.toggleJoinRequest'({channel, enabled, guard_bot}, context) {
    const {world, me, server, error} = context;
    const chat = channelOf(context, channel);
    if(!canAdminister(chat, me, 'change_info')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const guardBotId = guard_bot && guard_bot._ !== 'inputUserEmpty' ? userIdOf(context, guard_bot) : (guard_bot?._ === 'inputUserEmpty' ? 0 : undefined);
    return server.updates(me, toggleJoinRequest(world, chat, enabled, guardBotId));
  },

  'channels.toggleSignatures'({pFlags, channel}, context) {
    const {world, me, server, error} = context;
    const chat = channelOf(context, channel);
    if(!canAdminister(chat, me, 'change_info')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    return server.updates(me, toggleSignatures(world, chat, pFlags?.signatures_enabled, pFlags?.profiles_enabled));
  },

  'channels.togglePreHistoryHidden'({channel, enabled}, context) {
    const {world, me, server, error} = context;
    const chat = channelOf(context, channel);
    if(!canAdminister(chat, me, 'change_info')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    if(!!chat.hiddenPrehistory === !!enabled) {
      throw error('CHAT_NOT_MODIFIED');
    }
    return server.updates(me, togglePreHistoryHidden(world, chat, enabled));
  },

  'channels.joinChannel'({channel}, context) {
    const {world, me, server, error} = context;
    const chat = channelOf(context, channel);
    if(chat.banned.get(me)?.rights.pFlags.view_messages) {
      throw error('CHANNEL_PRIVATE');
    }
    if(chat.joinGuardBot) {
      world.joinQueries ??= new Map();
      const queryId = world.nextUid++;
      world.joinQueries.set(String(queryId), {botId: chat.joinGuardBot, channelId: chat.id, userId: me});
      return {
        _: 'messages.chatInviteJoinResultWebView',
        bot_id: chat.joinGuardBot,
        query_id: String(queryId),
        users: [world.userView(me, chat.joinGuardBot)]
      };
    }
    assertChannelLimit(world, me, error);
    if(chat.joinRequest) {
      addJoinRequest(world, chat, me);
      world.publish(chat.creatorId, pendingRequestsUpdate(chat));
      throw error('INVITE_REQUEST_SENT');
    }
    chat.members.add(me);
    chat.banned.delete(me);
    chat.roles.set(me, {inviterId: chat.creatorId, date: ++world.now});
    ++chat.pts;
    return {_: 'messages.chatInviteJoinResultOk', updates: server.updates(me, [{_: 'updateChannel', channel_id: chat.id}])};
  },

  'channels.leaveChannel'({channel}, context) {
    const {me, server, error} = context;
    const chat = channelOf(context, channel);
    if(!chat.members.has(me)) {
      throw error('USER_NOT_PARTICIPANT');
    }
    chat.members.delete(me);
    chat.roles.delete(me);
    ++chat.pts;
    return server.updates(me, [{_: 'updateChannel', channel_id: chat.id}]);
  },

  'channels.getInactiveChannels'(_params, {world, me}) {
    const inactive = [...world.chats.values()].filter((chat) => !chat.deleted && isChannel(chat) && chat.members.has(me) && chat.inactive);
    return {
      _: 'messages.inactiveChats',
      dates: inactive.map((chat) => chat.inactiveDate ?? chat.date),
      chats: inactive.map((chat) => world.chatView(me, chat.id)),
      users: []
    };
  },

  'channels.deleteChannel'({channel}, context) {
    const {world, me, server, error} = context;
    const chat = channelOf(context, channel);
    if(me !== chat.creatorId) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const members = [...chat.members];
    for(const entry of chat.linkedPeers || []) {
      if(entry.peer?._ === 'peerChannel') {
        const linked = world.chats.get(entry.peer.channel_id);
        if(linked?.linkedCommunityId === chat.id) linked.linkedCommunityId = undefined;
      } else if(entry.peer?._ === 'peerUser') {
        const linkedUser = world.users.get(entry.peer.user_id);
        if(linkedUser?.linkedCommunityId === chat.id) linkedUser.linkedCommunityId = undefined;
      }
    }
    chat.linkedPeers = [];
    chat.members.clear();
    chat.deleted = true;
    ++chat.pts;
    const update = {_: 'updateChannel', channel_id: chat.id};
    members.forEach((id) => id !== me && world.publish(id, update));
    return server.updates(me, [update]);
  },

  'channels.deleteParticipantHistory'({channel, participant}, context) {
    const {world, me, error} = context;
    const chat = channelOf(context, channel);
    if(!canAdminister(chat, me, 'delete_messages')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const target = world.peerFromInput(me, participant, error);
    const participantId = target.user_id ?? target.channel_id;
    const ids = chat.messages.filter((message) => message.fromId === participantId).map((message) => message.id);
    const page = ids.slice(0, 1);
    const {pts, ptsCount} = deleteChannelMessages(world, chat, me, page);
    return {_: 'messages.affectedHistory', pts, pts_count: ptsCount, offset: ids.length - page.length};
  },

  'channels.reportAntiSpamFalsePositive'({channel, msg_id}, context) {
    const chat = channelOf(context, channel);
    if(!adminRights(chat, context.me)) return false;
    const removal = chat.adminLogs.find(({action, user_id}) =>
      action._ === 'channelAdminLogEventActionDeleteMessage' && action.message.id === msg_id &&
      user_id === context.world.appConfig.telegram_antispam_user_id);
    if(!removal) return false;
    chat.reportedRemovals ??= new Set();
    chat.reportedRemovals.add(msg_id);
    return true;
  },

  'channels.getAdminLog'({channel, q, events_filter, admins, max_id, min_id, limit}, context) {
    const {world, me, error} = context;
    const chat = channelOf(context, channel);
    if(!adminRights(chat, me)) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const adminIds = admins ? admins.map((input) => userIdOf(context, input)) : undefined;
    const events = queryAdminLogs(world, chat, {q, eventsFilter: events_filter, adminIds, maxId: max_id, minId: min_id, limit});
    const extraPeers = [];
    for(const event of events) {
      if(event.user_id) extraPeers.push(peerUser(event.user_id));
      const {action} = event;
      if(action?.prev_participant?.user_id) extraPeers.push(peerUser(action.prev_participant.user_id));
      if(action?.new_participant?.user_id) extraPeers.push(peerUser(action.new_participant.user_id));
      if(action?.prev_invite?.admin_id) extraPeers.push(peerUser(action.prev_invite.admin_id));
      if(action?.new_invite?.admin_id) extraPeers.push(peerUser(action.new_invite.admin_id));
    }
    return {
      _: 'channels.adminLogResults',
      events,
      ...world.peersIn(me, chat.peer, events, extraPeers)
    };
  }
};
