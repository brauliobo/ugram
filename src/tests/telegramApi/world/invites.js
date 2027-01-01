import {chatParticipants} from './groups';

/** Invite links and join requests of a chat. */
export function exportInvite(world, chat, adminId, {permanent = false, title, expireDate, usageLimit, requestNeeded, subscriptionPricing} = {}) {
  chat.invites ??= [];
  permanent && chat.invites.forEach((invite) => invite.adminId === adminId && invite.permanent && (invite.revoked = true));
  const invite = {
    hash: `invite${chat.id}x${chat.invites.length + 1}`,
    adminId,
    permanent,
    title,
    expireDate,
    usageLimit,
    requestNeeded,
    subscriptionPricing,
    date: ++world.now,
    importers: [],
    requests: [],
    view: () => inviteView(invite)
  };
  chat.invites.push(invite);
  return invite;
}

export function inviteView(invite) {
  const {hash, adminId, permanent, revoked, requestNeeded, title, expireDate, usageLimit, subscriptionPricing, importers, requests, date} = invite;
  return {
    _: 'chatInviteExported',
    pFlags: {...(revoked && {revoked}), ...(permanent && {permanent}), ...(requestNeeded && {request_needed: true})},
    link: `https://t.me/+${hash}`,
    admin_id: adminId,
    date,
    ...(expireDate && {expire_date: expireDate}),
    ...(usageLimit && {usage_limit: usageLimit}),
    ...(importers.length && {usage: importers.length}),
    ...(requests.length && {requested: requests.length}),
    ...(title && {title}),
    ...(subscriptionPricing && {subscription_pricing: subscriptionPricing})
  };
}

export function addInviteImporter(world, invite, userId, {date = ++world.now, approvedBy, about} = {}) {
  const entry = {userId, date, approvedBy, about};
  invite.importers.push(entry);
  return entry;
}

export function addJoinRequest(world, chat, userId, {invite, about, date = ++world.now} = {}) {
  chat.requests ??= [];
  const entry = {userId, date, about, invite};
  chat.requests.push(entry);
  if(invite) {
    invite.requests.push(entry);
  }
  return entry;
}

export function pendingRequestsUpdate(chat) {
  const pending = chat.requests || [];
  return {
    _: 'updatePendingJoinRequests',
    peer: chat.peer,
    requests_pending: pending.length,
    recent_requesters: pending.slice(0, 3).map((request) => request.userId)
  };
}

export function reviewJoinRequest(world, chat, actorId, userId, approved) {
  chat.requests ??= [];
  const index = chat.requests.findIndex((request) => request.userId === userId);
  const [entry] = index === -1 ? [] : chat.requests.splice(index, 1);
  for(const invite of chat.invites || []) {
    invite.requests = invite.requests.filter((request) => request.userId !== userId);
  }
  const updates = [];
  if(approved) {
    chat.members.add(userId);
    chat.banned.delete(userId);
    chat.roles.set(userId, {inviterId: actorId, date: ++world.now});
    if(entry?.invite) {
      entry.invite.importers.push({userId, date: world.now, approvedBy: actorId, about: entry.about});
    }
    if(chat.kind === 'group') {
      ++chat.version;
      updates.push({_: 'updateChatParticipants', participants: chatParticipants(chat)});
    } else {
      ++chat.pts;
      updates.push({_: 'updateChannel', channel_id: chat.id});
    }
  }
  updates.push(pendingRequestsUpdate(chat));
  return updates;
}

export function findInviteByHash(world, hash) {
  for(const chat of world.chats.values()) {
    const invite = (chat.invites || []).find((candidate) => candidate.hash === hash);
    if(invite) {
      return {chat, invite};
    }
  }
  return {};
}

export function isInviteExpired(world, invite) {
  return !!invite.revoked ||
    (!!invite.expireDate && invite.expireDate <= world.now) ||
    (!!invite.usageLimit && invite.importers.length >= invite.usageLimit);
}
