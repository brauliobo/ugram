import {
  addMembers,
  adminRights,
  assertChannelLimit,
  canAdminister,
  canInvite,
  createGroup,
  editChatAdmin,
  editChatPhoto,
  editChatTitle,
  editDefaultBannedRights,
  editParticipantRank,
  fullFields,
  group,
  isChannel,
  migrateGroup,
  publishParticipants,
  removeChatUser,
  role,
  setChatHistoryTTL,
  toggleNoForwards
} from '../world/groups';
import {exportInvite, inviteView} from '../world/invites';
import {checkPassword} from '../world/srp';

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
    const target = world.users.get(userId);
    if(target?.notMutualContact) {
      throw error('USER_NOT_MUTUAL_CONTACT');
    }
    if(target?.privacyRestricted) {
      throw error('USER_PRIVACY_RESTRICTED');
    }

    return invitedUsers(context, addMembers(world, chat, me, [userId]));
  },

  'messages.deleteChatUser'({chat_id, user_id}, context) {
    const {world, me, server, error} = context;
    const chat = basicGroup(context, chat_id);
    const userId = userIdOf(context, user_id);
    if(!chat.members.has(userId)) {
      throw error('USER_NOT_PARTICIPANT');
    }
    if(userId !== me) {
      if(userId === chat.creatorId) {
        throw error('CHAT_ADMIN_REQUIRED');
      }
      if(!canAdminister(chat, me, 'ban_users') && role(chat, userId).inviterId !== me) {
        throw error('CHAT_ADMIN_REQUIRED');
      }
    }
    return server.updates(me, removeChatUser(world, chat, me, userId));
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
      usageLimit: params.usage_limit,
      subscriptionPricing: params.subscription_pricing
    });
    return inviteView(invite);
  },

  'messages.getExportedChatInvites'({pFlags, peer, admin_id, offset_link, limit = 50}, context) {
    const {world, me, error} = context;
    const chat = chatOf(context, peer);
    if(!canAdminister(chat, me, 'invite_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const adminId = admin_id?._ === 'inputUserSelf' ? me : userIdOf(context, admin_id);
    const revoked = !!pFlags?.revoked;
    let invites = (chat.invites ?? []).filter((invite) => invite.adminId === adminId && !!invite.revoked === revoked);
    if(offset_link) {
      const idx = invites.findIndex((invite) => `https://t.me/+${invite.hash}` === offset_link);
      invites = idx === -1 ? [] : invites.slice(idx + 1);
    }
    const page = invites.slice(0, limit);
    return {
      _: 'messages.exportedChatInvites',
      count: invites.length,
      invites: page.map(inviteView),
      users: [...new Set(page.map((invite) => invite.adminId))].map((id) => world.userView(me, id))
    };
  },

  'messages.getAdminsWithInvites'({peer}, context) {
    const {world, me, error} = context;
    const chat = chatOf(context, peer);
    if(!canAdminister(chat, me, 'invite_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const byAdmin = new Map();
    for(const invite of chat.invites || []) {
      if(invite.adminId === me) {
        continue;
      }
      const counts = byAdmin.get(invite.adminId) || {invitesCount: 0, revokedInvitesCount: 0};
      if(invite.revoked) {
        counts.revokedInvitesCount++;
      } else {
        counts.invitesCount++;
      }
      byAdmin.set(invite.adminId, counts);
    }
    const admins = [...byAdmin.entries()].map(([adminId, counts]) => ({
      _: 'chatAdminWithInvites',
      admin_id: adminId,
      invites_count: counts.invitesCount,
      revoked_invites_count: counts.revokedInvitesCount
    }));
    return {
      _: 'messages.chatAdminsWithInvites',
      admins,
      users: admins.map((admin) => world.userView(me, admin.admin_id))
    };
  },

  'messages.editExportedChatInvite'({pFlags, peer, link, expire_date, usage_limit, request_needed, title}, context) {
    const {world, me, error} = context;
    const chat = chatOf(context, peer);
    if(!canAdminister(chat, me, 'invite_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const target = (chat.invites || []).find((invite) => inviteView(invite).link === link);
    if(!target) {
      throw error('INVITE_HASH_INVALID');
    }
    if(expire_date !== undefined) target.expireDate = expire_date;
    if(usage_limit !== undefined) target.usageLimit = usage_limit;
    if(request_needed !== undefined) target.requestNeeded = request_needed;
    if(title !== undefined) target.title = title;
    const users = world.users.has(target.adminId) ? [world.userView(me, target.adminId)] : [];
    if(pFlags?.revoked) {
      target.revoked = true;
      if(target.permanent) {
        const replacement = exportInvite(world, chat, target.adminId, {permanent: true});
        return {
          _: 'messages.exportedChatInviteReplaced',
          invite: inviteView(target),
          new_invite: inviteView(replacement),
          users
        };
      }
    }
    return {
      _: 'messages.exportedChatInvite',
      invite: inviteView(target),
      users
    };
  },

  'messages.getExportedChatInvite'({peer, link}, context) {
    const {world, me, error} = context;
    const chat = chatOf(context, peer);
    if(!canAdminister(chat, me, 'invite_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const target = (chat.invites || []).find((invite) => inviteView(invite).link === link);
    if(!target) {
      throw error('INVITE_HASH_INVALID');
    }
    const users = world.users.has(target.adminId) ? [world.userView(me, target.adminId)] : [];
    return {
      _: 'messages.exportedChatInvite',
      invite: inviteView(target),
      users
    };
  },

  'messages.deleteExportedChatInvite'({peer, link}, context) {
    const {me, error} = context;
    const chat = chatOf(context, peer);
    if(!canAdminister(chat, me, 'invite_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const invites = chat.invites || [];
    const index = invites.findIndex((invite) => inviteView(invite).link === link);
    if(index === -1) {
      throw error('INVITE_HASH_INVALID');
    }
    invites.splice(index, 1);
    return true;
  },

  'messages.deleteRevokedExportedChatInvites'({peer, admin_id}, context) {
    const {me, error} = context;
    const chat = chatOf(context, peer);
    if(!canAdminister(chat, me, 'invite_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const adminId = admin_id?._ === 'inputUserSelf' ? me : userIdOf(context, admin_id);
    chat.invites = (chat.invites || []).filter((invite) => !(invite.adminId === adminId && invite.revoked));
    return true;
  },

  'messages.getChatInviteImporters'({pFlags, peer, link, q, offset_date = 0, offset_user, limit = 50}, context) {
    const {world, me, error} = context;
    const chat = chatOf(context, peer);
    if(!canAdminister(chat, me, 'invite_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const requested = !!pFlags?.requested;
    const target = link ? (chat.invites || []).find((invite) => inviteView(invite).link === link) : undefined;
    if(link && !target) {
      throw error('INVITE_HASH_INVALID');
    }
    let entries = requested ? (target ? target.requests : (chat.requests || [])) : (target ? target.importers : []);
    const needle = (q || '').trim().toLowerCase();
    if(needle) {
      entries = entries.filter((entry) => {
        const user = world.users.get(entry.userId);
        return user && `${user.firstName} ${user.lastName ?? ''} ${user.username ?? ''}`.toLowerCase().includes(needle);
      });
    }
    const totalCount = entries.length;
    const offsetUserId = offset_user?._ === 'inputUserEmpty' || !offset_user ? undefined : userIdOf(context, offset_user);
    if(offset_date || offsetUserId) {
      const index = entries.findIndex((entry) => entry.userId === offsetUserId && (!offset_date || entry.date === offset_date));
      if(index !== -1) {
        entries = entries.slice(index + 1);
      } else {
        entries = offset_date ? entries.filter((entry) => entry.date < offset_date) : [];
      }
    }
    const page = entries.slice(0, limit);
    return {
      _: 'messages.chatInviteImporters',
      count: totalCount,
      importers: page.map((entry) => ({
        _: 'chatInviteImporter',
        pFlags: {...(requested && {requested: true})},
        user_id: entry.userId,
        date: entry.date,
        ...(entry.about && {about: entry.about}),
        ...(entry.approvedBy && {approved_by: entry.approvedBy})
      })),
      users: [...new Set(page.map((entry) => entry.userId))].map((id) => world.userView(me, id))
    };
  },

  'messages.hideChatJoinRequest'({pFlags, peer, user_id}, context) {
    const {world, me, server, error} = context;
    const chat = chatOf(context, peer);
    if(!canAdminister(chat, me, 'invite_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const userId = userIdOf(context, user_id);
    const approved = !!pFlags?.approved;
    if(approved && chat.members.has(userId)) {
      throw error('USER_ALREADY_PARTICIPANT');
    }
    if(!(chat.requests || []).some((request) => request.userId === userId)) {
      throw error('HIDE_REQUESTER_MISSING');
    }
    return server.updates(me, reviewJoinRequest(world, chat, me, userId, approved));
  },

  'messages.hideAllChatJoinRequests'({pFlags, peer, link}, context) {
    const {world, me, server, error} = context;
    const chat = chatOf(context, peer);
    if(!canAdminister(chat, me, 'invite_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const target = link ? (chat.invites || []).find((invite) => inviteView(invite).link === link) : undefined;
    if(link && !target) {
      throw error('INVITE_HASH_INVALID');
    }
    const approved = !!pFlags?.approved;
    const targets = target ? [...target.requests] : [...(chat.requests || [])];
    const updates = [];
    for(const entry of targets) {
      updates.push(...reviewJoinRequest(world, chat, me, entry.userId, approved));
    }
    return server.updates(me, updates);
  },

  'messages.checkChatInvite'({hash}, context) {
    const {world, me, error} = context;
    if(!hash) {
      throw error('INVITE_HASH_EMPTY');
    }
    const {chat, invite} = findInviteByHash(world, hash);
    if(!invite || chat.deleted) {
      throw error('INVITE_HASH_INVALID');
    }
    if(isInviteExpired(world, invite)) {
      throw error('INVITE_HASH_EXPIRED');
    }
    if(chat.members.has(me)) {
      return {_: 'chatInviteAlready', chat: world.chatView(me, chat.id)};
    }
    const members = [...chat.members];
    return {
      _: 'chatInvite',
      pFlags: {
        ...(isChannel(chat) && {channel: true}),
        ...(chat.kind === 'channel' && {broadcast: true}),
        ...(chat.kind === 'supergroup' && {megagroup: true}),
        ...(invite.requestNeeded && {request_needed: true}),
        ...(chat.username && {public: true})
      },
      title: chat.title,
      ...(chat.about && {about: chat.about}),
      photo: chat.fullPhoto ?? (chat.photo?._ === 'photo' ? chat.photo : {_: 'photoEmpty', id: 0}),
      participants_count: members.length,
      ...(members.length && {participants: members.slice(0, 3).map((id) => world.userView(me, id))}),
      color: 0,
      ...(invite.subscriptionPricing && {subscription_pricing: invite.subscriptionPricing})
    };
  },

  'messages.importChatInvite'({hash}, context) {
    const {world, me, server, error} = context;
    if(!hash) {
      throw error('INVITE_HASH_EMPTY');
    }
    const {chat, invite} = findInviteByHash(world, hash);
    if(!invite || chat.deleted) {
      throw error('INVITE_HASH_INVALID');
    }
    if(isInviteExpired(world, invite)) {
      throw error('INVITE_HASH_EXPIRED');
    }
    if(chat.members.has(me)) {
      throw error('USER_ALREADY_PARTICIPANT');
    }
    if(invite.requestNeeded) {
      addJoinRequest(world, chat, me, {invite});
      world.publish(chat.creatorId, pendingRequestsUpdate(chat));
      throw error('INVITE_REQUEST_SENT');
    }
    if(isChannel(chat)) {
      assertChannelLimit(world, me, error);
    }
    group(chat);
    chat.members.add(me);
    chat.banned.delete(me);
    chat.formerMembers?.delete(me);
    chat.roles.set(me, {inviterId: invite.adminId, date: ++world.now});
    invite.importers.push({userId: me, date: world.now});
    if(isChannel(chat)) {
      ++chat.pts;
      const updates = [{_: 'updateChannel', channel_id: chat.id}];
      if(chat.kind === 'supergroup') {
        const sent = world.send(me, chat.peer, {action: {_: 'messageActionChatJoinedByLink', inviter_id: invite.adminId}});
        updates.push({_: 'updateNewChannelMessage', message: sent.message, pts: sent.pts, pts_count: 1});
      }
      return {_: 'messages.chatInviteJoinResultOk', updates: server.updates(me, updates)};
    }
    const sent = world.send(me, chat.peer, {action: {_: 'messageActionChatJoinedByLink', inviter_id: invite.adminId}});
    const participantsUpdate = publishParticipants(world, chat);
    return {
      _: 'messages.chatInviteJoinResultOk',
      updates: server.updates(me, [participantsUpdate, {_: 'updateNewMessage', message: sent.message, pts: sent.pts, pts_count: 1}])
    };
  },

  'messages.deleteChat'({chat_id}, context) {
    const {world, me, error} = context;
    const chat = basicGroup(context, chat_id);
    if(chat.creatorId !== me) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    chat.formerMembers ??= new Set();
    for(const userId of chat.members) {
      chat.formerMembers.add(userId);
    }
    chat.members.clear();
    chat.deleted = true;
    const historyIds = world.history(me, chat.peer).map((message) => message.id);
    if(historyIds.length) {
      world.delete(me, historyIds, true);
    }
    return true;
  },

  'messages.getFutureChatCreatorAfterLeave'({peer}, context) {
    const {world, me, error} = context;
    const chat = chatOf(context, peer);
    if(!chat || chat.deleted) {
      throw error('CHAT_ID_INVALID');
    }
    if(chat.creatorId !== me) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const candidates = [...chat.members].filter((id) => id !== me);
    const candidateId = candidates.find((id) => !!adminRights(chat, id)) ?? candidates[0];
    if(!candidateId) {
      throw error('CHAT_ID_INVALID');
    }
    return world.userView(me, candidateId);
  },

  'messages.editChatAdmin'({chat_id, user_id, is_admin}, context) {
    const {world, me, error} = context;
    const chat = basicGroup(context, chat_id);
    if(me !== chat.creatorId) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const userId = userIdOf(context, user_id);
    if(!chat.members.has(userId)) {
      throw error('USER_NOT_PARTICIPANT');
    }
    return editChatAdmin(world, chat, me, userId, is_admin);
  },

  'messages.editChatDefaultBannedRights'({peer, banned_rights}, context) {
    const {world, me, server, error} = context;
    const chat = chatOf(context, peer);
    if(!chat || (isChannel(chat) && chat.banned.get(me)?.rights.pFlags.view_messages)) {
      throw error('CHAT_ID_INVALID');
    }
    if(!canAdminister(chat, me, 'ban_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    return server.updates(me, editDefaultBannedRights(world, chat, banned_rights));
  },

  'messages.editChatParticipantRank'({peer, participant, rank}, context) {
    const {world, me, server, error} = context;
    const chat = chatOf(context, peer);
    if(!chat || !chat.members.has(me)) {
      throw error('CHAT_ID_INVALID');
    }
    const userId = userIdOf(context, participant);
    if(!chat.members.has(userId)) {
      throw error('USER_NOT_PARTICIPANT');
    }
    if(userId === me ? !canAdminister(chat, me, 'change_info') && chat.defaultRights.pFlags?.edit_rank : !canAdminister(chat, me, 'manage_ranks')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    return server.updates(me, editParticipantRank(world, chat, me, userId, rank));
  },

  'messages.migrateChat'({chat_id}, context) {
    const {world, me, server, error} = context;
    const chat = basicGroup(context, chat_id);
    if(me !== chat.creatorId) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    return server.updates(me, migrateGroup(world, chat, me));
  },

  'messages.editChatTitle'({chat_id, title: nextTitle}, context) {
    const {world, me, server, error} = context;
    const chat = basicGroup(context, chat_id);
    if(!canAdminister(chat, me, 'change_info')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const valid = title(context, nextTitle);
    if(chat.title === valid) {
      throw error('CHAT_NOT_MODIFIED');
    }
    return server.updates(me, editChatTitle(world, chat, me, valid));
  },

  'messages.editChatAbout'({peer, about}, context) {
    const {me, error} = context;
    const chat = chatOf(context, peer);
    if(!chat || (isChannel(chat) && chat.banned.get(me)?.rights.pFlags.view_messages)) {
      throw error('CHAT_ID_INVALID');
    }
    if(!canAdminister(chat, me, 'change_info')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    if(about.length > 255) {
      throw error('CHAT_ABOUT_TOO_LONG');
    }
    if((chat.about || '') === about) {
      throw error('CHAT_NOT_MODIFIED');
    }
    chat.about = about;
    return true;
  },

  'messages.editChatPhoto'({chat_id, photo}, context) {
    const {world, me, server, error} = context;
    const chat = basicGroup(context, chat_id);
    if(!canAdminister(chat, me, 'change_info')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    return server.updates(me, editChatPhoto(world, chat, me, photo, error));
  },

  'messages.toggleNoForwards'({peer, enabled}, context) {
    const {world, me, server, error} = context;
    const chat = chatOf(context, peer);
    if(!chat || (isChannel(chat) && chat.banned.get(me)?.rights.pFlags.view_messages)) {
      throw error('CHAT_ID_INVALID');
    }
    if(me !== chat.creatorId && !canAdminister(chat, me, 'change_info')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    if(!!chat.noForwards === !!enabled) {
      throw error('CHAT_NOT_MODIFIED');
    }
    return server.updates(me, toggleNoForwards(world, chat, enabled));
  },

  'messages.setHistoryTTL'({peer, period}, context) {
    const {world, me, server, error} = context;
    const chat = chatOf(context, peer);
    if(!chat || (isChannel(chat) && chat.banned.get(me)?.rights.pFlags.view_messages)) {
      throw error('CHAT_ID_INVALID');
    }
    if(!canAdminister(chat, me, 'change_info')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    return server.updates(me, setChatHistoryTTL(world, chat, period));
  },

  'messages.getChatInviteImporters'({pFlags, peer, link, q, offset_date = 0, offset_user, limit = 50}, context) {
    const {world, me, error} = context;
    const chat = chatOf(context, peer);
    if(!canAdminister(chat, me, 'invite_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const requested = !!pFlags?.requested;
    const matchingInvites = link ?
      (chat.invites || []).filter((invite) => inviteView(invite).link === link) :
      (chat.invites || []);
    const all = matchingInvites.flatMap((invite) => requested ? (invite.requests || []) : (invite.importers || []));
    const needle = (q || '').trim().toLowerCase();
    const filtered = needle ? all.filter((entry) => {
      const user = world.users.get(entry.userId);
      return user && `${user.firstName} ${user.lastName ?? ''} ${user.username ?? ''}`.toLowerCase().includes(needle);
    }) : all;
    const offsetUserId = offset_user?._ === 'inputUserEmpty' || !offset_user ? undefined : userIdOf(context, offset_user);
    let rest = filtered;
    if(offset_date || offsetUserId) {
      const idx = filtered.findIndex((entry) => entry.date === offset_date && entry.userId === offsetUserId);
      if(idx !== -1) {
        rest = filtered.slice(idx + 1);
      } else {
        rest = offset_date ? filtered.filter((entry) => entry.date < offset_date) : [];
      }
    }
    const slice = rest.slice(0, limit);
    return {
      _: 'messages.chatInviteImporters',
      count: filtered.length,
      importers: slice.map((entry) => ({
        _: 'chatInviteImporter',
        pFlags: requested ? {requested: true} : {},
        user_id: entry.userId,
        date: entry.date,
        ...(entry.about && {about: entry.about}),
        ...(entry.approvedBy && {approved_by: entry.approvedBy})
      })),
      users: [...new Set(slice.map((entry) => entry.userId))].map((id) => world.userView(me, id))
    };
  },

  'messages.hideChatJoinRequest'({pFlags, peer, user_id}, context) {
    const {world, me, error} = context;
    const chat = chatOf(context, peer);
    if(!canAdminister(chat, me, 'invite_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const targetUserId = userIdOf(context, user_id);
    const approved = !!pFlags?.approved;
    let found = false;
    for(const invite of chat.invites || []) {
      const idx = (invite.requests || []).findIndex((entry) => entry.userId === targetUserId);
      if(idx !== -1) {
        found = true;
        invite.requests.splice(idx, 1);
        if(approved) {
          chat.members.add(targetUserId);
          invite.importers.push({userId: targetUserId, date: world.now, approvedBy: me});
        }
      }
    }
    if(!found) {
      throw error('HIDE_REQUESTER_MISSING');
    }
    return {_: 'updates', updates: [], users: [], chats: [], date: world.now, seq: 0};
  },

  'messages.getFutureChatCreatorAfterLeave'({peer}, context) {
    const {world, me, error} = context;
    const chat = chatOf(context, peer);
    if(chat.creatorId !== me) {
      throw error('CHAT_CREATOR_REQUIRED');
    }
    const candidateId = [...chat.members].find((id) => id !== me);
    if(!candidateId) {
      throw error('CHAT_NOT_MODIFIED');
    }
    return world.userView(me, candidateId);
  },

  'messages.editChatCreator'({peer, user_id, password}, context) {
    const {world, me, session, server, error} = context;
    const chat = chatOf(context, peer);
    if(chat.creatorId !== me) {
      throw error('CHAT_CREATOR_REQUIRED');
    }
    const user = world.users.get(me);
    if(user?.password) {
      checkPassword(session, user.password, password, error);
    }
    const targetId = userIdOf(context, user_id);
    if(!chat.members.has(targetId)) {
      throw error('USER_NOT_PARTICIPANT');
    }
    chat.creatorId = targetId;
    const updates = chat.kind === 'group' ? [publishParticipants(world, chat)] : [{_: 'updateChannel', channel_id: chat.id}];
    return server.updates(me, updates);
  }
};
