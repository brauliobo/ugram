/** Invite links of a chat. */
export function exportInvite(world, chat, adminId, {permanent = false, title, expireDate, usageLimit, requestNeeded} = {}) {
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
    date: ++world.now,
    importers: [],
    requests: [],
    view: () => inviteView(invite)
  };
  chat.invites.push(invite);
  return invite;
}

export function inviteView(invite) {
  const {hash, adminId, permanent, revoked, requestNeeded, title, expireDate, usageLimit, importers, requests, date} = invite;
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
    ...(title && {title})
  };
}
