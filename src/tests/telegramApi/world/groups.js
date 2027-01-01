import {recordAdminLog} from './adminLog.js';
import {peerUser} from './entities.js';
import {mediaOf} from './media.js';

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
  if(chat.kind === 'community' && (chat.forbidden || banned?.rights.pFlags.view_messages)) {
    return {
      _: 'communityForbidden',
      pFlags: {},
      id: chat.id,
      access_hash: view.access_hash,
      title: chat.title
    };
  }
  if(isChannel(chat) && banned?.rights.pFlags.view_messages) {
    if(chat.kind === 'community') {
      return {
        _: 'communityForbidden',
        pFlags: {},
        id: chat.id,
        access_hash: view.access_hash,
        title: chat.title
      };
    }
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
  if(chat.kind === 'community') {
    return {
      ...view,
      photo: chatPhotoView(chat.photo),
      ...(admin && {admin_rights: admin}),
      default_banned_rights: chat.defaultRights
    };
  }
  const callActive = !!(chat.call && !chat.call.discarded);
  const callNotEmpty = !!(callActive && chat.call.participants?.size);
  if(chat.kind === 'group') {
    return {
      ...view,
      pFlags: {
        ...view.pFlags,
        ...(chat.migratedTo && {deactivated: true}),
        ...(chat.noForwards && {noforwards: true}),
        ...(callActive && {call_active: true}),
        ...(callNotEmpty && {call_not_empty: true})
      },
      photo: chatPhotoView(chat.photo),
      ...(chat.migratedTo && {
        migrated_to: {
          _: 'inputChannel',
          channel_id: chat.migratedTo.id,
          access_hash: world.accessHash(viewerId, chat.migratedTo.id)
        }
      }),
      ...(admin && {admin_rights: admin}),
      default_banned_rights: chat.defaultRights,
      version: chat.version
    };
  }

  const usernames = chat.usernames?.length ? chat.usernames.map((entry) => ({
    _: 'username',
    pFlags: {
      ...(entry.editable && {editable: true}),
      ...(entry.active && {active: true})
    },
    username: entry.username
  })) : undefined;
  const editablePrimary = usernames?.find((entry) => entry.pFlags.editable && entry.pFlags.active)?.username ?? chat.username;

  return {
    ...view,
    ...(editablePrimary !== undefined && {username: editablePrimary}),
    ...(usernames && {usernames}),
    pFlags: {
      ...view.pFlags,
      ...(chat.location && {has_geo: true}),
      ...(chat.monoforum && {monoforum: true}),
      ...(chat.slowmodeSeconds > 0 && {slowmode_enabled: true}),
      ...(chat.noForwards && {noforwards: true}),
      ...(chat.signatures && {signatures: true}),
      ...(chat.signatureProfiles && {signature_profiles: true}),
      ...(chat.joinRequest && {join_request: true}),
      ...(chat.joinToSend && {join_to_send: true}),
      ...(callActive && {call_active: true}),
      ...(callNotEmpty && {call_not_empty: true})
    },
    photo: chatPhotoView(chat.photo),
    ...(admin && {admin_rights: admin}),
    ...(chat.color && {color: chat.color}),
    ...(chat.profileColor && {profile_color: chat.profileColor}),
    ...(chat.level && {level: chat.level}),
    ...(chat.linkedMonoforumId && {linked_monoforum_id: chat.linkedMonoforumId}),
    ...(chat.emojiStatus && {emoji_status: chat.emojiStatus}),
    ...(chat.kind !== 'channel' && {default_banned_rights: chat.defaultRights}),
    ...(banned && {banned_rights: banned.rights}),
    ...(chat.paidMessageStars > 0 && {send_paid_messages_stars: chat.paidMessageStars})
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

export function botInfoView(user) {
  if(!user.bot || !(user.botInfo || user.botMenuButton)) return undefined;
  return {
    _: 'botInfo',
    pFlags: {},
    ...user.botInfo,
    user_id: user.id,
    ...(user.botMenuButton && {
      menu_button: {
        _: 'botMenuButton',
        text: user.botMenuButton.text,
        url: user.botMenuButton.url
      }
    })
  };
}

function chatBotInfos(world, chat) {
  return [...chat.members]
  .map((userId) => botInfoView(world.users.get(userId)))
  .filter(Boolean);
}

/** The `full_chat` fields that depend on who asks. */
export function fullFields(chat, viewerId, world) {
  group(chat);
  const canManageInvites = canAdminister(chat, viewerId, 'invite_users');
  const invite = canManageInvites && chat.invites?.find((invite) => invite.adminId === viewerId && invite.permanent && !invite.revoked);
  const pending = chat.requests || [];
  const common = {
    id: chat.id,
    about: chat.about,
    notify_settings: {_: 'peerNotifySettings', pFlags: {}},
    ...(chat.pinnedMsgId && {pinned_msg_id: chat.pinnedMsgId}),
    ...(chat.fullPhoto && {chat_photo: chat.fullPhoto}),
    ...(invite && {exported_invite: invite.view()}),
    ...(canManageInvites && pending.length && {
      requests_pending: pending.length,
      recent_requesters: pending.slice(0, 3).map((request) => request.userId)
    }),
    ...(chat.call && !chat.call.discarded && {call: chat.call.inputFor(viewerId)}),
    ...(chat.defaultJoinAs?.get(viewerId) && {groupcall_default_join_as: chat.defaultJoinAs.get(viewerId)})
  };
  if(chat.kind === 'group') {
    const botInfo = chatBotInfos(world, chat);
    return {
      _: 'chatFull',
      pFlags: {...(viewerId === chat.creatorId && {can_set_username: true})},
      ...common,
      participants: chatParticipants(chat),
      ...(botInfo.length && {bot_info: botInfo}),
      ...(chat.availableReactions && {available_reactions: chat.availableReactions}),
      ...(chat.reactionsLimit !== undefined && {reactions_limit: chat.reactionsLimit})
    };
  }

  if(chat.kind === 'community') {
    const bannedCount = [...chat.banned.values()].filter((ban) => ban.rights.pFlags.view_messages).length;
    const adminsCount = [...chat.members].filter((userId) => adminRights(chat, userId)).length;
    return {
      _: 'communityFull',
      pFlags: {},
      id: chat.id,
      about: chat.about,
      chat_photo: chat.fullPhoto ?? {_: 'photoEmpty', id: 0},
      linked_peers: chat.linkedPeers || [],
      admins_count: adminsCount,
      kicked_count: bannedCount,
      peer_link_requests_pending: (chat.peerLinkRequests || []).length
    };
  }

  const admin = !!adminRights(chat, viewerId);
  const banned = [...chat.banned.values()];
  return {
    _: 'channelFull',
    ...(chat.verification && {bot_verification: chat.verification}),
    pFlags: {
      ...(chat.restrictedSponsored && {restricted_sponsored: true}),
      ...((admin || (chat.kind !== 'channel' && !chat.participantsHidden)) && {can_view_participants: true}),
      ...(admin && {can_view_stats: true}),
      ...(admin && chat.kind === 'supergroup' && {can_set_stickers: true, can_set_location: true}),
      ...(viewerId === chat.creatorId && {can_set_username: true, can_delete_channel: true}),
      ...(admin && chat.statsDc && {can_view_stats: true}),
      ...(chat.participantsHidden && {participants_hidden: true}),
      ...(chat.hiddenPrehistory && {hidden_prehistory: true}),
      ...(chat.antispam && {antispam: true}),
      ...(chat.paidMessageStars > 0 && {paid_messages_available: true}),
      ...(chat.paidMediaAllowed && {paid_media_allowed: true}),
      ...(chat.paidReactionsAvailable && {paid_reactions_available: true}),
      ...(chat.stargiftsAvailable && {stargifts_available: true})
    },
    chat_photo: chat.fullPhoto ?? {_: 'photoEmpty', id: 0},
    bot_info: chatBotInfos(world, chat),
    ...common,
    ...(chat.location && {location: chat.location}),
    ...(chat.stickerset && {stickerset: chat.stickerset}),
    ...(chat.emojiset && {emojiset: chat.emojiset}),
    ...(chat.linkedChatId && {linked_chat_id: chat.linkedChatId}),
    ...(admin && {stats_dc: chat.statsDc ?? 2}),
    ...(chat.availableReactions && {available_reactions: chat.availableReactions}),
    ...(chat.reactionsLimit !== undefined && {reactions_limit: chat.reactionsLimit}),
    participants_count: chat.members.size,
    pts: chat.pts,
    ...(chat.ttlPeriod !== undefined && {ttl_period: chat.ttlPeriod}),
    ...(chat.migratedFrom && {
      migrated_from_chat_id: chat.migratedFrom.id,
      migrated_from_max_id: chat.migratedFrom.maxId
    }),
    ...(chat.slowmodeSeconds && {slowmode_seconds: chat.slowmodeSeconds}),
    ...(chat.boostsUnrestrict !== undefined && {boosts_unrestrict: chat.boostsUnrestrict}),
    ...(chat.paidMessageStars !== undefined && {send_paid_messages_stars: chat.paidMessageStars}),
    ...(chat.mainTab && {main_tab: chat.mainTab}),
    ...(chat.savedGifts?.length && {stargifts_count: chat.savedGifts.length}),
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
  if(chat.kind === 'channel' || chat.kind === 'community') {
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
  const service = announce(world, chat, actorId, {_: 'messageActionChatDeleteUser', user_id: userId});
  chat.members.delete(userId);
  chat.formerMembers ??= new Set();
  chat.formerMembers.add(userId);
  chat.roles.delete(userId);
  const participantsUpdate = publishParticipants(world, chat);
  if(actorId === userId) {
    world.publish(userId, participantsUpdate);
  }
  return [participantsUpdate, service];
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
  if(isChannel(chat)) {
    recordAdminLog(world, chat, actorId, {
      _: 'channelAdminLogEventActionParticipantToggleBan',
      prev_participant: prevParticipant ?? {_: 'channelParticipantLeft', peer: peerUser(userId)},
      new_participant: newParticipant
    });
  }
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

export function editChatAdmin(world, chat, actorId, userId, isAdmin) {
  group(chat);
  const current = role(chat, userId);
  if(isAdmin) {
    chat.roles.set(userId, {
      ...current,
      promotedBy: actorId,
      date: ++world.now,
      adminRights: rights('chatAdminRights', ['change_info', 'delete_messages', 'ban_users', 'invite_users', 'pin_messages', 'manage_call'])
    });
  } else {
    chat.roles.set(userId, {inviterId: current.inviterId, date: current.date, ...(current.rank && {rank: current.rank})});
  }
  ++chat.version;
  const update = {_: 'updateChatParticipantAdmin', chat_id: chat.id, user_id: userId, is_admin: !!isAdmin, version: chat.version};
  chat.members.forEach((memberId) => world.publish(memberId, update));
  return true;
}

export function editChannelAdmin(world, chat, actorId, userId, adminRightsObj, rank) {
  group(chat);
  const hadRecord = chat.members.has(userId) || chat.banned.has(userId);
  const prevParticipant = hadRecord ? channelParticipant(chat, userId, actorId) : undefined;
  if(!chat.members.has(userId)) {
    chat.members.add(userId);
    chat.banned.delete(userId);
  }
  const hasAnyRight = Object.keys(adminRightsObj?.pFlags || {}).some((flag) => adminRightsObj.pFlags[flag]);
  const current = role(chat, userId);
  const nextRank = rank !== undefined ? rank : current.rank;
  if(hasAnyRight || userId === chat.creatorId) {
    chat.roles.set(userId, {
      inviterId: current.inviterId ?? actorId,
      promotedBy: userId === chat.creatorId ? chat.creatorId : actorId,
      date: ++world.now,
      adminRights: adminRightsObj,
      ...(nextRank ? {rank: nextRank} : {})
    });
  } else {
    chat.roles.set(userId, {
      inviterId: current.inviterId ?? actorId,
      date: current.date,
      ...(nextRank ? {rank: nextRank} : {})
    });
  }
  const newParticipant = channelParticipant(chat, userId, actorId);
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
  if(isChannel(chat)) {
    recordAdminLog(world, chat, actorId, {
      _: 'channelAdminLogEventActionParticipantToggleAdmin',
      prev_participant: prevParticipant ?? {_: 'channelParticipantLeft', peer: peerUser(userId)},
      new_participant: newParticipant
    });
  }
  chat.members.forEach((memberId) => world.publish(memberId, update));
  return [update, {_: 'updateChannel', channel_id: chat.id}];
}

export function editDefaultBannedRights(world, chat, bannedRights) {
  group(chat);
  chat.defaultRights = bannedRights;
  if(chat.kind === 'group') {
    ++chat.version;
  }
  const update = {
    _: 'updateChatDefaultBannedRights',
    peer: chat.peer,
    default_banned_rights: bannedRights,
    version: chat.kind === 'group' ? chat.version : 0
  };
  const chatUpdate = isChannel(chat) ? {_: 'updateChannel', channel_id: chat.id} : {_: 'updateChat', chat_id: chat.id};
  chat.members.forEach((memberId) => world.publish(memberId, update));
  return [update, chatUpdate];
}

export function editParticipantRank(world, chat, actorId, userId, rank) {
  group(chat);
  const trimmed = String(rank || '').trim();
  const prevParticipant = isChannel(chat) ? channelParticipant(chat, userId, actorId) : undefined;
  const current = role(chat, userId);
  chat.roles.set(userId, {
    ...current,
    ...(trimmed ? {rank: trimmed} : {rank: undefined})
  });
  if(chat.kind === 'group') {
    ++chat.version;
    const update = {_: 'updateChatParticipantRank', chat_id: chat.id, user_id: userId, rank: trimmed, version: chat.version};
    chat.members.forEach((memberId) => world.publish(memberId, update));
    return [update, publishParticipants(world, chat)];
  }
  const newParticipant = channelParticipant(chat, userId, actorId);
  const update = {
    _: 'updateChannelParticipant',
    pFlags: {},
    channel_id: chat.id,
    date: ++world.now,
    actor_id: actorId,
    user_id: userId,
    prev_participant: prevParticipant,
    new_participant: newParticipant,
    qts: 0
  };
  ++chat.pts;
  chat.log.push(update);
  chat.members.forEach((memberId) => world.publish(memberId, update));
  return [update];
}

export function migrateGroup(world, chat, actorId) {
  group(chat);
  const creator = world.users.get(chat.creatorId);
  const members = [...chat.members].filter((id) => id !== chat.creatorId).map((id) => world.users.get(id));
  const supergroup = group(world.addChat('supergroup', {title: chat.title, creator, members}));
  supergroup.about = chat.about;
  supergroup.defaultRights = chat.defaultRights;
  supergroup.photo = chat.photo;
  chat.roles.forEach((entry, userId) => supergroup.roles.set(userId, {...entry}));
  chat.banned.forEach((entry, userId) => supergroup.banned.set(userId, {...entry}));
  const maxId = chat.messages.length ? chat.messages[chat.messages.length - 1].id : 1;
  supergroup.migratedFrom = {id: chat.id, maxId};
  chat.migratedTo = supergroup;
  ++chat.version;
  const migrateTo = announce(world, chat, actorId, {_: 'messageActionChatMigrateTo', channel_id: supergroup.id});
  const migrateFrom = announce(world, supergroup, actorId, {_: 'messageActionChannelMigrateFrom', title: chat.title, chat_id: chat.id});
  const chatUpdate = {_: 'updateChat', chat_id: chat.id};
  const channelUpdate = {_: 'updateChannel', channel_id: supergroup.id};
  supergroup.members.forEach((memberId) => {
    world.publish(memberId, chatUpdate);
    world.publish(memberId, channelUpdate);
  });
  return [chatUpdate, channelUpdate, migrateTo, migrateFrom];
}

export function toggleSlowMode(world, chat, seconds) {
  group(chat);
  chat.slowmodeSeconds = seconds;
  const update = {_: 'updateChannel', channel_id: chat.id};
  chat.members.forEach((memberId) => world.publish(memberId, update));
  return [update];
}

export function toggleAntiSpam(world, chat, enabled) {
  group(chat);
  chat.antispam = !!enabled;
  const update = {_: 'updateChannel', channel_id: chat.id};
  chat.members.forEach((memberId) => world.publish(memberId, update));
  return [update];
}

export function setBoostsToUnblock(world, chat, boosts) {
  group(chat);
  chat.boostsUnrestrict = boosts || undefined;
  const update = {_: 'updateChannel', channel_id: chat.id};
  chat.members.forEach((memberId) => world.publish(memberId, update));
  return [update];
}

export function updatePaidMessagesPrice(world, chat, stars, broadcastAllowed) {
  group(chat);
  const updates = [{_: 'updateChannel', channel_id: chat.id}];
  if(chat.kind === 'channel') {
    if(broadcastAllowed) {
      const inbox = world.chats.get(chat.linkedMonoforumId) ?? world.addChat('supergroup', {
        title: chat.title, creator: world.users.get(chat.creatorId)
      });
      inbox.monoforum = true;
      inbox.linkedMonoforumId = chat.id;
      inbox.paidMessageStars = Number(stars);
      chat.linkedMonoforumId = inbox.id;
      updates.push({_: 'updateChannel', channel_id: inbox.id});
    } else {
      delete chat.linkedMonoforumId;
    }
  } else {
    chat.paidMessageStars = Number(stars);
  }
  chat.members.forEach((memberId) => world.publish(memberId, updates[0]));
  return updates;
}

export function editChatTitle(world, chat, actorId, nextTitle) {
  group(chat);
  const prevTitle = chat.title;
  chat.title = nextTitle;
  const update = isChannel(chat) ? {_: 'updateChannel', channel_id: chat.id} : {_: 'updateChat', chat_id: chat.id};
  if(chat.kind === 'group') {
    ++chat.version;
  } else {
    recordAdminLog(world, chat, actorId, {
      _: 'channelAdminLogEventActionChangeTitle',
      prev_value: prevTitle,
      new_value: nextTitle
    });
  }
  chat.members.forEach((memberId) => world.publish(memberId, update));
  if(chat.kind === 'community') {
    return [update];
  }
  const service = announce(world, chat, actorId, {_: 'messageActionChatEditTitle', title: nextTitle});
  return [update, service];
}

export function editChatPhoto(world, chat, actorId, inputPhoto, error) {
  group(chat);
  let fullPhoto;
  let action;
  if(!inputPhoto || inputPhoto._ === 'inputChatPhotoEmpty') {
    chat.photo = undefined;
    chat.fullPhoto = undefined;
    action = {_: 'messageActionChatDeletePhoto'};
  } else {
    const file = inputPhoto.file;
    const bytes = mediaOf(world).assembleUpload(actorId, file, error);
    fullPhoto = mediaOf(world).registerPhoto({width: 256, height: 256, bytes, thumb: true, stripped: true});
    chat.photo = {id: fullPhoto.id, dc_id: fullPhoto.dc_id};
    chat.fullPhoto = fullPhoto;
    action = {_: 'messageActionChatEditPhoto', photo: fullPhoto};
  }
  if(chat.kind === 'group') {
    ++chat.version;
  }
  const update = isChannel(chat) ? {_: 'updateChannel', channel_id: chat.id} : {_: 'updateChat', chat_id: chat.id};
  chat.members.forEach((memberId) => world.publish(memberId, update));
  if(chat.kind === 'community') {
    return [update];
  }
  const service = announce(world, chat, actorId, action);
  return [update, service];
}

export function isValidUsername(username) {
  return typeof(username) === 'string' && /^[a-zA-Z][a-zA-Z0-9_]{3,30}[a-zA-Z0-9]$/.test(username);
}

export function findUsernameOwner(world, username) {
  const target = String(username || '').toLowerCase();
  if(!target) return undefined;
  for(const chat of world.chats.values()) {
    if(chat.username?.toLowerCase() === target) return chat;
    if(chat.usernames?.some((entry) => entry.username.toLowerCase() === target)) return chat;
  }
  return undefined;
}

export function setChannelUsername(world, chat, username) {
  group(chat);
  const next = String(username || '');
  chat.username = next || undefined;
  if(chat.usernames) {
    const idx = chat.usernames.findIndex((entry) => entry.editable);
    if(next) {
      if(idx >= 0) chat.usernames[idx] = {username: next, editable: true, active: true};
      else chat.usernames.unshift({username: next, editable: true, active: true});
    } else if(idx >= 0) {
      chat.usernames.splice(idx, 1);
    }
  }
  const update = {_: 'updateChannel', channel_id: chat.id};
  chat.members.forEach((memberId) => world.publish(memberId, update));
  return true;
}

export function toggleCollectibleUsername(world, chat, username, active) {
  group(chat);
  const entry = chat.usernames?.find((item) => item.username === username);
  if(entry) {
    entry.active = !!active;
  }
  const update = {_: 'updateChannel', channel_id: chat.id};
  chat.members.forEach((memberId) => world.publish(memberId, update));
  return !!entry;
}

export function reorderCollectibleUsernames(world, chat, order) {
  group(chat);
  if(chat.usernames) {
    const byName = new Map(chat.usernames.map((entry) => [entry.username, entry]));
    const reordered = [];
    for(const name of order) {
      if(byName.has(name)) {
        reordered.push(byName.get(name));
        byName.delete(name);
      }
    }
    for(const rest of byName.values()) {
      reordered.push(rest);
    }
    chat.usernames = reordered;
  }
  const update = {_: 'updateChannel', channel_id: chat.id};
  chat.members.forEach((memberId) => world.publish(memberId, update));
  return true;
}

export function deactivateCollectibleUsernames(world, chat) {
  group(chat);
  chat.username = undefined;
  if(chat.usernames) {
    chat.usernames = chat.usernames.filter((entry) => !entry.editable);
    chat.usernames.forEach((entry) => {
      entry.active = false;
    });
  }
  const update = {_: 'updateChannel', channel_id: chat.id};
  chat.members.forEach((memberId) => world.publish(memberId, update));
  return true;
}

export function getUserNoForwards(world, me, otherId) {
  const map = (world._userNoForwards ??= new Map());
  return {
    myEnabled: !!map.get(`${me}:${otherId}`),
    peerEnabled: !!map.get(`${otherId}:${me}`)
  };
}

export function setUserNoForwards(world, me, otherId, enabled) {
  const map = (world._userNoForwards ??= new Map());
  if(enabled) {
    map.set(`${me}:${otherId}`, true);
  } else {
    map.delete(`${me}:${otherId}`);
    map.delete(`${otherId}:${me}`);
  }
}

export function toggleUserNoForwards(world, me, otherId, enabled, requestMsgId, error) {
  const prev = getUserNoForwards(world, me, otherId);
  const prevValue = prev.myEnabled || prev.peerEnabled;
  if(!requestMsgId && prev.myEnabled === !!enabled) {
    throw error('CHAT_NOT_MODIFIED');
  }
  const updates = [];
  const targetPeer = peerUser(otherId);
  if(requestMsgId) {
    const reqMsg = world.message(me, targetPeer, requestMsgId);
    if(reqMsg?.action?._ === 'messageActionNoForwardsRequest') {
      reqMsg.action = {...reqMsg.action, pFlags: {...reqMsg.action.pFlags, expired: true}};
      const pts = ++world.account(me).pts;
      const editUpdate = {_: 'updateEditMessage', message: world.messageView(me, reqMsg), pts, pts_count: 1};
      world.log(me, editUpdate);
      updates.push(editUpdate);
    }
  }
  setUserNoForwards(world, me, otherId, enabled);
  const sent = world.send(me, targetPeer, {
    action: {_: 'messageActionNoForwardsToggle', prev_value: prevValue, new_value: !!enabled}
  });
  updates.push({_: 'updateNewMessage', message: world.messageView(me, sent.message), pts: sent.pts, pts_count: 1});
  return updates;
}

export function toggleNoForwards(world, chat, enabled) {
  group(chat);
  chat.noForwards = !!enabled;
  if(chat.kind === 'group') {
    ++chat.version;
  }
  const update = isChannel(chat) ? {_: 'updateChannel', channel_id: chat.id} : {_: 'updateChat', chat_id: chat.id};
  chat.members.forEach((memberId) => world.publish(memberId, update));
  return [update];
}

export function toggleJoinRequest(world, chat, enabled, guardBotId) {
  group(chat);
  chat.joinRequest = !!enabled;
  if(guardBotId !== undefined) {
    chat.guardBotId = guardBotId || undefined;
  }
  const update = {_: 'updateChannel', channel_id: chat.id};
  chat.members.forEach((memberId) => world.publish(memberId, update));
  return [update];
}

export function toggleSignatures(world, chat, signaturesEnabled, profilesEnabled) {
  group(chat);
  chat.signatures = !!signaturesEnabled;
  chat.signatureProfiles = !!(signaturesEnabled && profilesEnabled);
  const update = {_: 'updateChannel', channel_id: chat.id};
  chat.members.forEach((memberId) => world.publish(memberId, update));
  return [update];
}

export function togglePreHistoryHidden(world, chat, enabled) {
  group(chat);
  chat.hiddenPrehistory = !!enabled;
  const update = {_: 'updateChannel', channel_id: chat.id};
  chat.members.forEach((memberId) => world.publish(memberId, update));
  return [update];
}

export function setChatHistoryTTL(world, chat, period) {
  group(chat);
  chat.ttlPeriod = period;
  const update = isChannel(chat) ? {_: 'updateChannel', channel_id: chat.id} : {_: 'updateChat', chat_id: chat.id};
  const ttlUpdate = {_: 'updatePeerHistoryTTL', peer: chat.peer, ttl_period: period};
  chat.members.forEach((memberId) => world.publish(memberId, update));
  return [update, ttlUpdate];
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

export function assertChannelLimit(world, userId, error) {
  if(world.maxChannels === undefined) {
    return;
  }
  const joined = [...world.chats.values()].filter((chat) => !chat.deleted && isChannel(chat) && chat.members.has(userId)).length;
  if(joined >= world.maxChannels) {
    throw error('CHANNELS_TOO_MUCH');
  }
}
