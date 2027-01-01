export default {
  'communities.getJoinedCommunities'(params, {world, me}) {
    const chats = [...world.chats.values()]
    .filter((chat) => chat.kind === 'community' && chat.members.has(me))
    .map((chat) => world.chatView(me, chat.id));
    return {_: 'messages.chats', chats};
  },

  'communities.getPeerLinkRequests'({community, offset = '', limit = 100}, {world, me, error}) {
    const target = world.peerFromInput(me, community, error);
    const chat = world.chats.get(target.channel_id);
    if(chat?.kind !== 'community' || !chat.members.has(me)) {
      throw error('CHANNEL_INVALID');
    }
    const all = chat.peerLinkRequests || [];
    const start = offset ? Number(offset) || 0 : 0;
    const pageSize = Math.min(limit || 100, chat.peerLinkRequestPageSize || 100);
    const slice = all.slice(start, start + pageSize);
    const nextOffset = start + slice.length < all.length ? String(start + slice.length) : undefined;
    const requests = slice.map((request) => ({
      _: 'communityPeerRequest',
      pFlags: {...(request.visible !== false && {visible: true})},
      peer: request.peer,
      requested_by: request.requestedById,
      date: request.date ?? world.now
    }));
    const peers = world.peersIn(me, requests);
    const requestedByIds = new Set(requests.map((request) => request.requested_by));
    const seenUserIds = new Set(peers.users.map((user) => user.id));
    for(const userId of requestedByIds) {
      if(!seenUserIds.has(userId) && world.users.has(userId)) {
        seenUserIds.add(userId);
        peers.users.push(world.userView(me, userId));
      }
    }
    return {
      _: 'communities.peerLinkRequests',
      pFlags: {},
      total_count: all.length,
      requests,
      ...(nextOffset ? {next_offset: nextOffset} : {}),
      ...peers
    };
  }
};
