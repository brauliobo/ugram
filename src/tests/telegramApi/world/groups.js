/** Group and channel state: roles, rights, bans and what each account is shown of them. */

const FOREVER = 0x7fffffff;
const CREATOR_RIGHTS = [
  'change_info', 'post_messages', 'edit_messages', 'delete_messages', 'ban_users', 'invite_users', 'pin_messages',
  'add_admins', 'manage_call', 'other', 'manage_topics', 'post_stories', 'edit_stories', 'delete_stories',
  'manage_direct_messages', 'manage_ranks'
];

export const rights = (type, flags = [], extra) => ({_: type, pFlags: Object.fromEntries(flags.map((flag) => [flag, true])), ...extra});
export const isChannel = (chat) => chat.kind !== 'group';

/** The fields a chat gets once something about its members or settings is read or changed. */
export function group(chat) {
  chat.about ??= '';
  chat.roles ??= new Map();
  chat.banned ??= new Map();
  chat.version ??= 1;
  chat.defaultRights ??= rights('chatBannedRights', [], {until_date: FOREVER});
  return chat;
}

export function role(chat, userId) {
  return group(chat).roles.get(userId) ?? {inviterId: chat.creatorId, date: chat.date};
}

export function adminRights(chat, userId) {
  if(userId === chat.creatorId) {
    return role(chat, userId).adminRights ?? rights('chatAdminRights', CREATOR_RIGHTS);
  }

  return chat.members.has(userId) ? role(chat, userId).adminRights : undefined;
}

export function canAdminister(chat, userId, flag) {
  return userId === chat.creatorId || !!adminRights(chat, userId)?.pFlags[flag];
}

/** What a plain member may do: the chat's default restrictions and their own. */
export function memberMay(chat, userId, flag) {
  return chat.members.has(userId) && !group(chat).defaultRights.pFlags[flag] && !chat.banned.get(userId)?.rights.pFlags[flag];
}

export const canInvite = (chat, userId) => canAdminister(chat, userId, 'invite_users') ||
  (chat.kind !== 'channel' && memberMay(chat, userId, 'invite_users'));

export const chatPhotoView = (photo) => photo ? {_: 'chatPhoto', pFlags: {}, photo_id: photo.id, dc_id: photo.dc_id} : {_: 'chatPhotoEmpty'};

/** Adds what the viewer's role decides to the plain `chat` or `channel` constructor. */
export function groupView(world, viewerId, chat, view) {
  group(chat);
  const banned = chat.banned.get(viewerId);
  if(isChannel(chat) && banned?.rights.pFlags.view_messages) {
    const {broadcast, megagroup} = view.pFlags;
    return {
      _: 'channelForbidden',
      pFlags: {...(broadcast && {broadcast}), ...(megagroup && {megagroup})},
      id: chat.id,
      access_hash: view.access_hash,
      title: chat.title
    };
  }

  const admin = adminRights(chat, viewerId);
  const callActive = !!(chat.call && !chat.call.discarded);
  const callNotEmpty = !!(callActive && chat.call.participants?.size);
  return {
    ...view,
    pFlags: {
      ...view.pFlags,
      ...(callActive && {call_active: true}),
      ...(callNotEmpty && {call_not_empty: true})
    },
    photo: chatPhotoView(chat.photo),
    ...(admin && {admin_rights: admin}),
    ...(chat.kind !== 'channel' && {default_banned_rights: chat.defaultRights}),
    ...(chat.kind === 'group' && {version: chat.version}),
    ...(isChannel(chat) && banned && {banned_rights: banned.rights})
  };
}

export function chatParticipant(chat, userId) {
  const {inviterId, date, rank, adminRights} = role(chat, userId);
  const common = {user_id: userId, ...(rank && {rank})};
  if(userId === chat.creatorId) {
    return {_: 'chatParticipantCreator', ...common};
  }

  return {_: adminRights ? 'chatParticipantAdmin' : 'chatParticipant', ...common, inviter_id: inviterId, date};
}

export const chatParticipants = (chat) => ({
  _: 'chatParticipants',
  chat_id: chat.id,
  participants: [...group(chat).members].map((userId) => chatParticipant(chat, userId)),
  version: chat.version
});

/** The `full_chat` fields that depend on who asks. */
export function fullFields(chat, viewerId) {
  group(chat);
  const invite = canAdminister(chat, viewerId, 'invite_users') && chat.invites?.find((invite) => invite.adminId === viewerId && invite.permanent);
  const common = {
    id: chat.id,
    about: chat.about,
    notify_settings: {_: 'peerNotifySettings', pFlags: {}},
    ...(chat.pinnedMsgId && {pinned_msg_id: chat.pinnedMsgId}),
    ...(chat.photo && {chat_photo: chat.photo}),
    ...(invite && {exported_invite: invite.view()}),
    ...(chat.call && !chat.call.discarded && {call: chat.call.inputFor(viewerId)}),
    ...(chat.defaultJoinAs?.get(viewerId) && {groupcall_default_join_as: chat.defaultJoinAs.get(viewerId)})
  };
  if(chat.kind === 'group') {
    return {_: 'chatFull', pFlags: {...(viewerId === chat.creatorId && {can_set_username: true})}, ...common, participants: chatParticipants(chat)};
  }

  if(chat.kind === 'community') {
    return {
      _: 'communityFull',
      pFlags: {},
      id: chat.id,
      about: chat.about,
      chat_photo: chat.photo || {_: 'photoEmpty', id: 0},
      linked_peers: chat.linkedPeers || [],
      admins_count: 1,
      kicked_count: 0,
      peer_link_requests_pending: (chat.peerLinkRequests || []).length
    };
  }

  const admin = !!adminRights(chat, viewerId);
  const banned = [...chat.banned.values()];
  return {
    _: 'channelFull',
    pFlags: {
      ...((admin || (chat.kind !== 'channel' && !chat.participantsHidden)) && {can_view_participants: true}),
      ...(viewerId === chat.creatorId && {can_set_username: true, can_delete_channel: true}),
      ...(admin && chat.statsDc && {can_view_stats: true}),
      ...(chat.participantsHidden && {participants_hidden: true})
    },
    chat_photo: {_: 'photoEmpty', id: 0},
    bot_info: [],
    ...common,
    ...(admin && chat.statsDc && {stats_dc: chat.statsDc}),
    participants_count: chat.members.size,
    pts: chat.pts,
    ...(admin && {
      admins_count: [...chat.members].filter((userId) => adminRights(chat, userId)).length,
      kicked_count: banned.filter((ban) => ban.rights.pFlags.view_messages).length,
      banned_count: banned.filter((ban) => !ban.rights.pFlags.view_messages).length
    })
  };
}

const serviceUpdate = (chat, {message, pts}) =>
  ({_: isChannel(chat) ? 'updateNewChannelMessage' : 'updateNewMessage', message, pts, pts_count: 1});

/** A service message from `actorId`, as the update their request is answered with. */
export const announce = (world, chat, actorId, action) => serviceUpdate(chat, world.send(actorId, chat.peer, {action}));

/** Every member learns the new participant list of a basic group. */
export function publishParticipants(world, chat) {
  ++chat.version;
  const update = {_: 'updateChatParticipants', participants: chatParticipants(chat)};
  chat.members.forEach((userId) => world.publish(userId, update));
  return update;
}

function join(world, chat, actorId, userIds) {
  userIds.forEach((userId) => {
    chat.members.add(userId);
    chat.banned.delete(userId);
    chat.roles.set(userId, {inviterId: actorId, date: world.now});
    isChannel(chat) && world.publish(userId, {_: 'updateChannel', channel_id: chat.id});
  });
}

/** Splits invitees into those who can be added and those whose privacy settings refuse it. */
function invitees(world, userIds) {
  const refused = (userId) => world.users.get(userId).refusesInvites;
  return {
    added: userIds.filter((userId) => !refused(userId)),
    missing: userIds.filter(refused).map((userId) => {
      const reason = refused(userId);
      const pFlags = typeof(reason) === 'object' ? {
        ...(reason.premiumWouldAllowInvite && {premium_would_allow_invite: true}),
        ...(reason.premiumRequiredForPm && {premium_required_for_pm: true})
      } : {};
      return {_: 'missingInvitee', pFlags, user_id: userId};
    })
  };
}

export function canViewParticipants(chat, userId) {
  if(chat.kind === 'channel') {
    return !!adminRights(chat, userId);
  }
  return !!adminRights(chat, userId) || (chat.members.has(userId) && !group(chat).participantsHidden);
}

export function channelParticipant(chat, userId, viewerId) {
  const info = role(chat, userId);
  if(userId === chat.creatorId) {
    return {
      _: 'channelParticipantCreator',
      pFlags: {},
      user_id: userId,
      admin_rights: adminRights(chat, userId),
      ...(info.rank && {rank: info.rank})
    };
  }
  const banned = group(chat).banned.get(userId);
  if(banned) {
    return {
      _: 'channelParticipantBanned',
      pFlags: {...(banned.rights.pFlags?.view_messages && {left: true})},
      peer: {_: 'peerUser', user_id: userId},
      kicked_by: banned.kickedBy,
      date: banned.date,
      banned_rights: banned.rights,
      ...(info.rank && {rank: info.rank})
    };
  }
  if(info.adminRights) {
    const canEdit = viewerId === chat.creatorId || info.promotedBy === viewerId;
    return {
      _: 'channelParticipantAdmin',
      pFlags: {
        ...(canEdit && {can_edit: true}),
        ...(userId === viewerId && {self: true})
      },
      user_id: userId,
      ...(userId === viewerId && {inviter_id: info.inviterId}),
      promoted_by: info.promotedBy ?? chat.creatorId,
      date: info.date,
      admin_rights: info.adminRights,
      ...(info.rank && {rank: info.rank})
    };
  }
  if(userId === viewerId) {
    return {
      _: 'channelParticipantSelf',
      pFlags: {},
      user_id: userId,
      inviter_id: info.inviterId,
      date: info.date,
      ...(info.rank && {rank: info.rank})
    };
  }
  return {
    _: 'channelParticipant',
    pFlags: {},
    user_id: userId,
    date: info.date,
    ...(info.rank && {rank: info.rank})
  };
}

function matchesParticipantQuery(world, userId, query) {
  const q = query?.trim().toLowerCase();
  if(!q) {
    return true;
  }
  const user = world.users.get(userId);
  if(!user) {
    return false;
  }
  return [user.firstName, user.lastName, user.username]
  .filter(Boolean)
  .some((value) => value.toLowerCase().includes(q));
}

export function listChannelParticipants(world, chat, viewerId, filter, offset = 0, limit = 50) {
  group(chat);
  let ids;
  switch(filter?._) {
    case 'channelParticipantsKicked':
      ids = [...chat.banned.entries()]
      .filter(([, ban]) => ban.rights.pFlags?.view_messages)
      .map(([userId]) => userId)
      .filter((userId) => matchesParticipantQuery(world, userId, filter.q));
      break;
    case 'channelParticipantsBanned':
      ids = [...chat.banned.entries()]
      .filter(([, ban]) => !ban.rights.pFlags?.view_messages)
      .map(([userId]) => userId)
      .filter((userId) => matchesParticipantQuery(world, userId, filter.q));
      break;
    case 'channelParticipantsAdmins':
      ids = [...chat.members].filter((userId) => !!adminRights(chat, userId));
      break;
    case 'channelParticipantsBots':
      ids = [...chat.members].filter((userId) => !!world.users.get(userId)?.bot);
      break;
    case 'channelParticipantsContacts': {
      const contacts = world.users.get(viewerId)?.contacts;
      ids = [...chat.members]
      .filter((userId) => contacts?.has(userId))
      .filter((userId) => matchesParticipantQuery(world, userId, filter.q));
      break;
    }
    case 'channelParticipantsSearch':
    case 'channelParticipantsMentions':
      ids = [...chat.members].filter((userId) => matchesParticipantQuery(world, userId, filter.q));
      break;
    case 'channelParticipantsRecent':
    default:
      ids = [...chat.members];
      break;
  }
  const slice = ids.slice(offset, offset + limit);
  const participants = slice.map((userId) => channelParticipant(chat, userId, viewerId));
  return {count: ids.length, participants};
}

export function removeChatUser(world, chat, actorId, userId) {
  group(chat);
  chat.members.delete(userId);
  chat.roles.delete(userId);
  const participantsUpdate = publishParticipants(world, chat);
  if(actorId === userId) {
    world.publish(userId, participantsUpdate);
  }
  const updates = [participantsUpdate];
  if(actorId !== userId) {
    const service = announce(world, chat, actorId, {_: 'messageActionChatDeleteUser', user_id: userId});
    updates.push(service);
  } else {
    const sent = world.send(actorId, chat.peer, {action: {_: 'messageActionChatDeleteUser', user_id: userId}});
    updates.push(serviceUpdate(chat, sent));
  }
  return updates;
}

export function editChannelBanned(world, chat, actorId, userId, bannedRights) {
  group(chat);
  const hadRecord = chat.members.has(userId) || chat.banned.has(userId);
  const prevParticipant = hadRecord ? channelParticipant(chat, userId, actorId) : undefined;
  const isKicked = !!bannedRights.pFlags?.view_messages;
  const hasRestrictedFlags = Object.keys(bannedRights.pFlags || {}).some((flag) => bannedRights.pFlags[flag]);
  if(isKicked) {
    chat.members.delete(userId);
    chat.roles.delete(userId);
    chat.banned.set(userId, {kickedBy: actorId, date: ++world.now, rights: bannedRights});
  } else if(hasRestrictedFlags) {
    chat.banned.set(userId, {kickedBy: actorId, date: ++world.now, rights: bannedRights});
  } else {
    chat.banned.delete(userId);
  }
  const hasRecordNow = chat.members.has(userId) || chat.banned.has(userId);
  const newParticipant = hasRecordNow ?
    channelParticipant(chat, userId, actorId) :
    {_: 'channelParticipantLeft', peer: {_: 'peerUser', user_id: userId}};
  const update = {
    _: 'updateChannelParticipant',
    pFlags: {},
    channel_id: chat.id,
    date: ++world.now,
    actor_id: actorId,
    user_id: userId,
    ...(prevParticipant && {prev_participant: prevParticipant}),
    new_participant: newParticipant,
    qts: 0
  };
  ++chat.pts;
  chat.log.push(update);
  chat.members.forEach((memberId) => world.publish(memberId, update));
  world.publish(userId, update);
  return [update, {_: 'updateChannel', channel_id: chat.id}];
}

export function toggleParticipantsHidden(world, chat, enabled) {
  group(chat);
  chat.participantsHidden = !!enabled;
  const update = {_: 'updateChannel', channel_id: chat.id};
  chat.members.forEach((memberId) => world.publish(memberId, update));
  return [update];
}

export function createGroup(world, actorId, title, userIds) {
  const {added, missing} = invitees(world, userIds);
  const users = [actorId, ...added].map((userId) => world.users.get(userId));
  const chat = group(world.addChat('group', {title, creator: users[0], members: users.slice(1)}));
  const service = announce(world, chat, actorId, {_: 'messageActionChatCreate', title, users: [...chat.members]});
  return {chat, missing, updates: [publishParticipants(world, chat), service]};
}

export function createChannelChat(world, actorId, {title, about, broadcast}) {
  const chat = group(world.addChat(broadcast ? 'channel' : 'supergroup', {title, creator: world.users.get(actorId)}));
  chat.about = about;
  const service = announce(world, chat, actorId, {_: 'messageActionChannelCreate', title});
  return {chat, updates: [{_: 'updateChannel', channel_id: chat.id}, service]};
}

/** Adds users to a chat of either kind; the caller has checked that `actorId` may. */
export function addMembers(world, chat, actorId, userIds) {
  group(chat);
  const {added, missing} = invitees(world, userIds.filter((userId) => !chat.members.has(userId)));
  const updates = [];
  if(added.length) {
    join(world, chat, actorId, added);
    chat.kind === 'group' && updates.push(publishParticipants(world, chat));
    // Channels do not announce new subscribers.
    chat.kind !== 'channel' && updates.push(announce(world, chat, actorId, {_: 'messageActionChatAddUser', users: added}));
    isChannel(chat) && updates.push({_: 'updateChannel', channel_id: chat.id});
  }

  return {missing, updates};
}
