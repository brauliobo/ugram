export default {
  'communities.getJoinedCommunities'(params, {world, me}) {
    const chats = [...world.chats.values()]
    .filter((chat) => chat.kind === 'community' && chat.members.has(me))
    .map((chat) => world.chatView(me, chat.id));
    return {_: 'messages.chats', chats};
  },

  'communities.toggleCommunityCollapsedInDialogs'({pFlags, community}, {server, world, me, error}) {
    const target = world.peerFromInput(me, community, error);
    const chat = world.chats.get(target.channel_id);
    if(chat?.kind !== 'community') {
      throw error('CHANNEL_INVALID');
    }
    if(!chat.members.has(me)) {
      throw error('CHANNEL_PRIVATE');
    }
    chat.collapsedInDialogs = !!pFlags?.collapsed;
    return server.updates(me, [{_: 'updateChannel', channel_id: chat.id}]);
  },

  'communities.getParticipantJoinedChats'({community, participant}, {world, me, error}) {
    const target = world.peerFromInput(me, community, error);
    const chat = world.chats.get(target.channel_id);
    if(chat?.kind !== 'community') {
      throw error('CHANNEL_INVALID');
    }
    const participantPeer = world.peerFromInput(me, participant, error);
    const participantId = participantPeer.user_id;
    const creatorChatIds = [];
    const joinedChatIds = [];
    const linkedChats = [];
    for(const entry of chat.linkedPeers || []) {
      if(entry.peer?._ !== 'peerChannel') {
        continue;
      }
      const linked = world.chats.get(entry.peer.channel_id);
      if(!linked || !linked.members.has(participantId)) {
        continue;
      }
      joinedChatIds.push(linked.id);
      if(linked.creatorId === participantId) {
        creatorChatIds.push(linked.id);
      }
      linkedChats.push(entry.peer);
    }
    return {
      _: 'communities.participantJoinedChats',
      creator_chat_ids: creatorChatIds,
      joined_chat_ids: joinedChatIds,
      ...world.peersIn(me, linkedChats)
    };
  },

  'communities.toggleParticipantBanned'({pFlags, community, participant}, {world, me, error}) {
    const target = world.peerFromInput(me, community, error);
    const chat = world.chats.get(target.channel_id);
    if(chat?.kind !== 'community') {
      throw error('CHANNEL_INVALID');
    }
    const participantPeer = world.peerFromInput(me, participant, error);
    const userId = participantPeer.user_id;
    const unban = !!pFlags?.unban;
    if(unban) {
      chat.banned?.delete(userId);
    } else {
      chat.members.delete(userId);
      chat.banned ??= new Map();
      chat.banned.set(userId, {rights: {_: 'chatBannedRights', pFlags: {view_messages: true}, until_date: 0x7fffffff}, kickedBy: me, date: world.now});
    }
    return true;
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
