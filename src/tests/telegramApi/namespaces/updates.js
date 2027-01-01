export default {
  'updates.getState'(params, {world, me, session}) {
    const unread = world.dialogPeers(me).filter((peer) => world.unread(me, peer).length).length;
    return {_: 'updates.state', pts: world.account(me).pts, qts: 0, date: world.now, seq: session.seq, unread_count: unread};
  },

  'updates.getDifference'({pts}, context) {
    const {world, me, server, session} = context;
    const missed = world.account(me).log.filter((update) => update.pts > pts);
    if(!missed.length) {
      return {_: 'updates.differenceEmpty', date: world.now, seq: session.seq};
    }

    const isNew = (update) => update._ === 'updateNewMessage';
    const messages = missed.filter(isNew).map((update) => world.messageView(me, update.message));
    const other = server.updates(me, missed.filter((update) => !isNew(update)));
    return {
      _: 'updates.difference',
      new_messages: messages,
      new_encrypted_messages: [],
      other_updates: other.updates,
      ...world.peersIn(me, messages, other.updates),
      state: server.handlers['updates.getState']({}, context)
    };
  },

  'updates.getChannelDifference'({channel, pts}, {world, me, server, error}) {
    const chat = world.chats.get(world.peerFromInput(me, channel, error).channel_id);
    const community = chat?.linkedCommunityId ? world.chats.get(chat.linkedCommunityId) : undefined;
    const communityViewable = community?.members.has(me) && community.linkedPeers?.some((entry) => {
      return entry.peer?._ === 'peerChannel' && entry.peer.channel_id === chat.id && entry.pFlags?.can_view_history;
    });
    if(!chat || chat.banned?.get(me)?.rights.pFlags.view_messages || (!chat.members.has(me) && !chat.username && !communityViewable)) {
      throw error('CHANNEL_PRIVATE');
    }
    const missed = chat.log.filter((update) => update.pts > pts);
    if(!missed.length) {
      return {_: 'updates.channelDifferenceEmpty', pFlags: {final: true}, pts: chat.pts};
    }

    const isNew = (update) => update._ === 'updateNewChannelMessage';
    const messages = missed.filter(isNew).map((update) => world.messageView(me, update.message));
    const other = server.updates(me, missed.filter((update) => !isNew(update)));
    return {
      _: 'updates.channelDifference',
      pFlags: {final: true},
      pts: chat.pts,
      new_messages: messages,
      other_updates: other.updates,
      ...world.peersIn(me, chat.peer, messages, other.updates)
    };
  }
};
