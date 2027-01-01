import {peerChannel, peerKey, peerUser} from '../world/entities';
import {canAdminister, group} from '../world/groups';
import {groupCallsOf} from '../world/groupCalls';

function chatOf({world, me, error}, peer) {
  const target = world.peerFromInput(me, peer, error);
  const id = target.chat_id ?? target.channel_id;
  const chat = id ? world.chats.get(id) : undefined;
  if(!chat) {
    throw error('PEER_ID_INVALID');
  }
  return group(chat);
}

function callOf(input, {server, me, error}) {
  return groupCallsOf(server).find(input, me, error);
}

function requireManageCall(chat, me, error) {
  if(!canAdminister(chat, me, 'manage_call')) {
    throw error('GROUPCALL_FORBIDDEN');
  }
}

export default {
  'phone.createGroupCall'({pFlags, peer, title, schedule_date}, context) {
    const {server, world, me, error} = context;
    const chat = chatOf(context, peer);
    if(!canAdminister(chat, me, 'manage_call')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const {updatesFor} = groupCallsOf(server).create(chat, me, {
      title,
      scheduleDate: schedule_date,
      rtmpStream: !!pFlags?.rtmp_stream
    });
    const updates = updatesFor(me);
    const service = world.history(me, chat.peer)[0];
    if(service) {
      updates.push({_: chat.kind === 'group' ? 'updateNewMessage' : 'updateNewChannelMessage', message: service, pts: chat.pts || world.account(me).pts, pts_count: 1});
    }
    return server.updates(me, updates);
  },

  'phone.getGroupCall'({call: input, limit}, context) {
    const {server, me} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    const {participants, users, chats} = gc.peerViewsFor(call, me);
    const slice = limit > 0 ? participants.slice(0, limit) : [];
    return {
      _: 'phone.groupCall',
      call: gc.view(call, me),
      participants: slice,
      participants_next_offset: '',
      chats,
      users
    };
  },

  'phone.getGroupParticipants'({call: input, ids, sources, offset, limit}, context) {
    const {server, world, me} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    let {participants} = gc.peerViewsFor(call, me);
    if(ids?.length) {
      const wanted = new Set(ids.map((id) => peerKey(world.peerFromInput(me, id, context.error))));
      participants = participants.filter((p) => wanted.has(peerKey(p.peer)));
    }
    if(sources?.length) {
      const wanted = new Set(sources);
      participants = participants.filter((p) => wanted.has(p.source));
    }
    const start = offset ? Number(offset) : 0;
    const sliced = participants.slice(start, start + limit);
    const {users, chats} = world.peersIn(me, sliced);
    return {
      _: 'phone.groupParticipants',
      count: participants.length,
      participants: sliced,
      next_offset: '',
      chats,
      users,
      version: call.version
    };
  },

  'phone.joinGroupCall'({pFlags, call: input, join_as, block, params}, context) {
    const {server, world, me, error} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    if(call.discarded) {
      throw error('GROUPCALL_INVALID');
    }
    const joinAsPeer = world.peerFromInput(me, join_as, error);
    const data = params?.data ? JSON.parse(params.data) : {};
    let blockUpdate;
    if(block) {
      const {serverBlock, nextOffset} = gc.appendBlock(call, 0, block);
      blockUpdate = {
        _: 'updateGroupCallChainBlocks',
        call: gc.input(call, me),
        sub_chain_id: 0,
        blocks: [serverBlock],
        next_offset: nextOffset
      };
    }
    const {updatesFor} = gc.join(call, me, joinAsPeer, {
      source: data.ssrc,
      data,
      muted: !!pFlags?.muted,
      videoStopped: !!pFlags?.video_stopped
    });
    const connectionUpdate = {
      _: 'updateGroupCallConnection',
      pFlags: {},
      params: {_: 'dataJSON', data: JSON.stringify(call.rtmpStream ? {rtmp: true} : gc.sfuParams(data))}
    };
    return server.updates(me, [connectionUpdate, ...updatesFor(me), ...(blockUpdate ? [blockUpdate] : [])]);
  },

  'phone.leaveGroupCall'({call: input, source}, context) {
    const {server, me} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    const self = [...call.participants.values()].find((p) => p.ownerId === me && (source === undefined || p.source === (source | 0)));
    const {updatesFor} = self ? gc.leave(call, self.peer) : {updatesFor: () => []};
    return server.updates(me, updatesFor(me));
  },

  'phone.discardGroupCall'({call: input}, context) {
    const {server, me, error} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    if(call.chat) {
      requireManageCall(call.chat, me, error);
    }
    if(call.discarded) {
      throw error('GROUPCALL_ALREADY_DISCARDED');
    }
    if(call.story) {
      if(call.creatorId !== me) throw error('GROUPCALL_FORBIDDEN');
      server.world.stories.deleteStory(call.story.peer, call.story.id);
    }
    const {updatesFor} = gc.discard(call, me);
    return server.updates(me, updatesFor(me));
  },

  'phone.editGroupCallParticipant'(params, context) {
    const {server, world, me, error} = context;
    const gc = groupCallsOf(server);
    const call = callOf(params.call, context);
    const targetPeer = world.peerFromInput(me, params.participant, error);
    const existing = call.participants.get(peerKey(targetPeer));
    if(!existing) {
      throw error('PARTICIPANT_JOIN_MISSING');
    }
    if(existing.ownerId !== me && (params.muted !== undefined || params.video_stopped !== undefined)) {
      requireManageCall(call.chat, me, error);
    }
    const {updatesFor} = gc.editParticipant(call, me, targetPeer, {
      muted: params.muted,
      volume: params.volume,
      raiseHand: params.raise_hand,
      videoStopped: params.video_stopped
    });
    return server.updates(me, updatesFor(me));
  },

  'phone.editGroupCallTitle'({call: input, title}, context) {
    const {server, me, error} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    requireManageCall(call.chat, me, error);
    call.title = title;
    ++call.version;
    const updatesFor = (viewerId) => [{_: 'updateGroupCall', pFlags: {}, peer: call.chat.peer, call: gc.view(call, viewerId)}];
    gc.publishToChat(call, updatesFor);
    return server.updates(me, updatesFor(me));
  },

  'phone.toggleGroupCallSettings'({pFlags, call: input, join_muted, messages_enabled}, context) {
    const {server, me, error} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    requireManageCall(call.chat, me, error);
    if(join_muted !== undefined) call.joinMuted = join_muted;
    if(messages_enabled !== undefined) call.messagesEnabled = messages_enabled;
    if(pFlags?.reset_invite_hash) call.inviteHash = `gc-${call.id}-${++call.version}`;
    ++call.version;
    const updatesFor = (viewerId) => [{_: 'updateGroupCall', pFlags: {}, peer: call.chat.peer, call: gc.view(call, viewerId)}];
    gc.publishToChat(call, updatesFor);
    return server.updates(me, updatesFor(me));
  },

  'phone.toggleGroupCallRecord'({pFlags, call: input}, context) {
    const {server, world, me, error} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    requireManageCall(call.chat, me, error);
    call.recordStartDate = pFlags?.start ? world.now : undefined;
    ++call.version;
    const updatesFor = (viewerId) => [{_: 'updateGroupCall', pFlags: {}, peer: call.chat.peer, call: gc.view(call, viewerId)}];
    gc.publishToChat(call, updatesFor);
    return server.updates(me, updatesFor(me));
  },

  'phone.checkGroupCall'({call: input, sources}, context) {
    const call = callOf(input, context);
    return (sources || []).filter((source) => call.activeSources.has(source >>> 0));
  },

  'phone.getGroupCallJoinAs'({peer}, context) {
    const {world, me} = context;
    const chat = chatOf(context, peer);
    const extraChannels = [...world.chats.values()].filter((c) => {
      return c.id !== chat.id && c.kind === 'channel' && canAdminister(c, me, 'post_messages');
    });
    const peers = [peerUser(me), ...extraChannels.map((c) => peerChannel(c.id))];
    return {
      _: 'phone.joinAsPeers',
      peers,
      chats: extraChannels.map((c) => world.chatView(me, c.id)),
      users: [world.userView(me, me)]
    };
  },

  'phone.saveDefaultSendAs'({call: input, send_as}, context) {
    const call = callOf(input, context);
    const {world, me, error} = context;
    call.senders ??= new Map();
    call.senders.set(me, world.peerFromInput(me, send_as, error));
    return true;
  },

  'phone.saveDefaultGroupCallJoinAs'({peer, join_as}, context) {
    const {world, me, error} = context;
    const chat = chatOf(context, peer);
    const joinAsPeer = world.peerFromInput(me, join_as, error);
    chat.defaultJoinAs ??= new Map();
    chat.defaultJoinAs.set(me, joinAsPeer);
    return true;
  },

  'phone.exportGroupCallInvite'({call: input}, context) {
    const call = callOf(input, context);
    return {
      _: 'phone.exportedGroupCallInvite',
      link: `https://t.me/+${call.inviteHash}`
    };
  },

  'phone.inviteToGroupCall'({call: input, users}, context) {
    const {server, world, me, error} = context;
    const call = callOf(input, context);
    const userIds = users.map((u) => world.peerFromInput(me, u, error).user_id);
    const {message, pts} = world.send(me, call.chat.peer, {
      action: {_: 'messageActionInviteToGroupCall', call: groupCallsOf(server).input(call, me), users: userIds}
    });
    return server.updates(me, [{
      _: call.chat.kind === 'group' ? 'updateNewMessage' : 'updateNewChannelMessage',
      message,
      pts,
      pts_count: 1
    }]);
  },

  'phone.joinGroupCallPresentation'({call: input, params}, context) {
    const {server, me, error} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    const self = [...call.participants.values()].find((p) => p.ownerId === me);
    if(!self) {
      throw error('PARTICIPANT_JOIN_MISSING');
    }
    const data = params?.data ? JSON.parse(params.data) : {};
    const {updatesFor} = gc.joinPresentation(call, self.peer, data);
    return server.updates(me, updatesFor(me));
  },

  'phone.leaveGroupCallPresentation'({call: input}, context) {
    const {server, me} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    const self = [...call.participants.values()].find((p) => p.ownerId === me);
    const {updatesFor} = self ? gc.leavePresentation(call, self.peer) : {updatesFor: () => []};
    return server.updates(me, updatesFor(me));
  },

  'phone.startScheduledGroupCall'({call: input}, context) {
    const {server, me, error} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    requireManageCall(call.chat, me, error);
    if(!call.scheduleDate) {
      throw error('GROUPCALL_ALREADY_STARTED');
    }
    const {updatesFor} = gc.startScheduled(call);
    return server.updates(me, updatesFor(me));
  },

  'phone.toggleGroupCallStartSubscription'({call: input, subscribed}, context) {
    const {server, me, error} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    if(!call.scheduleDate) {
      throw error('GROUPCALL_ALREADY_STARTED');
    }
    subscribed ? call.subscribedUsers.add(me) : call.subscribedUsers.delete(me);
    ++call.version;
    const updatesFor = (viewerId) => [{_: 'updateGroupCall', pFlags: {}, peer: call.chat.peer, call: gc.view(call, viewerId)}];
    return server.updates(me, updatesFor(me));
  },

  'phone.getGroupCallStars'({call: input}, context) {
    callOf(input, context);
    return {_: 'phone.groupCallStars', total_stars: 0, top_donors: [], chats: [], users: []};
  },

  'phone.createConferenceCall'({pFlags, block, params}, context) {
    const {server, me} = context;
    const gc = groupCallsOf(server);
    const call = gc.createConference(me);
    const updates = [{_: 'updateGroupCall', pFlags: {}, call: gc.view(call, me)}];
    if(pFlags?.join && block) {
      const data = params?.data ? JSON.parse(params.data) : {};
      const {serverBlock, nextOffset} = gc.appendBlock(call, 0, block);
      const {updatesFor} = gc.join(call, me, peerUser(me), {
        source: data.ssrc,
        data,
        muted: !!pFlags?.muted,
        videoStopped: !!pFlags?.video_stopped
      });
      updates.push(
        {_: 'updateGroupCallConnection', pFlags: {}, params: {_: 'dataJSON', data: JSON.stringify(gc.sfuParams(data))}},
        ...updatesFor(me),
        {_: 'updateGroupCallChainBlocks', call: gc.input(call, me), sub_chain_id: 0, blocks: [serverBlock], next_offset: nextOffset}
      );
    }
    return server.updates(me, updates);
  },

  'phone.inviteConferenceCallParticipant'({pFlags, call: input, user_id}, context) {
    const {server, world, me, error} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    const targetId = world.peerFromInput(me, user_id, error).user_id;
    call.invitedUsers.add(targetId);
    const otherParticipants = [...call.participants.values()].map((p) => p.peer);
    const {message, pts} = world.send(me, peerUser(targetId), {
      action: {
        _: 'messageActionConferenceCall',
        pFlags: {active: true, ...(pFlags?.video && {video: true})},
        call_id: call.id,
        ...(otherParticipants.length && {other_participants: otherParticipants})
      }
    });
    return server.updates(me, [
      {_: 'updateGroupCall', pFlags: {}, call: gc.view(call, me)},
      {_: 'updateNewMessage', message, pts, pts_count: 1}
    ]);
  },

  'phone.declineConferenceCallInvite'({msg_id}, context) {
    const {server, world, me, error} = context;
    const msg = world.account(me).messages.find((m) => m.id === msg_id);
    if(!msg?.action || msg.action._ !== 'messageActionConferenceCall') {
      throw error('MESSAGE_ID_INVALID');
    }
    msg.action = {...msg.action, pFlags: {missed: true}};
    return server.updates(me, []);
  },

  'phone.deleteConferenceCallParticipants'({call: input, ids, block}, context) {
    const {server, me} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    const {serverBlock, nextOffset} = gc.appendBlock(call, 0, block);
    const updates = [
      {_: 'updateGroupCallChainBlocks', call: gc.input(call, me), sub_chain_id: 0, blocks: [serverBlock], next_offset: nextOffset}
    ];
    for(const id of ids) {
      const {updatesFor} = gc.leave(call, peerUser(id));
      updates.push(...updatesFor(me));
    }
    return server.updates(me, updates);
  },

  'phone.sendConferenceCallBroadcast'({call: input, block}, context) {
    const {server, me} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    const {serverBlock, nextOffset} = gc.appendBlock(call, 1, block);
    return server.updates(me, [{
      _: 'updateGroupCallChainBlocks',
      call: gc.input(call, me),
      sub_chain_id: 1,
      blocks: [serverBlock],
      next_offset: nextOffset
    }]);
  },

  'phone.getGroupCallChainBlocks'({call: input, sub_chain_id, offset, limit}, context) {
    const {server, me} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    const chain = call.chains[sub_chain_id] || [];
    const blocks = offset < 0 ? (limit > 0 ? chain.slice(-limit) : []) : chain.slice(offset, offset + limit);
    const nextOffset = offset < 0 ? chain.length : offset + blocks.length;
    return server.updates(me, [{
      _: 'updateGroupCallChainBlocks',
      call: gc.input(call, me),
      sub_chain_id,
      blocks,
      next_offset: nextOffset
    }]);
  },

  'phone.sendGroupCallEncryptedMessage'({call: input, encrypted_message}, context) {
    const {server, world, me} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    for(const p of call.participants.values()) {
      if(p.ownerId === me) continue;
      world.publish(p.ownerId, {
        _: 'updateGroupCallEncryptedMessage',
        call: gc.input(call, p.ownerId),
        from_id: peerUser(me),
        encrypted_message
      });
    }
    return true;
  },

  'phone.getGroupCallStreamRtmpUrl'({peer, revoke}, context) {
    const {server, world, me, error} = context;
    const self = world.peerFromInput(me, peer, error).user_id === me;
    const chat = self ? world.users.get(me) : chatOf(context, peer);
    if(!self && !canAdminister(chat, me, 'manage_call')) throw error('CHAT_ADMIN_REQUIRED');
    const {url, key} = groupCallsOf(server).rtmpUrlFor(chat, !!revoke);
    return {_: 'phone.groupCallStreamRtmpUrl', url, key};
  },

  'phone.getGroupCallStreamChannels'({call: input}, context) {
    const {server} = context;
    const call = callOf(input, context);
    return {_: 'phone.groupCallStreamChannels', channels: groupCallsOf(server).streamChannels(call)};
  },

  'phone.sendGroupCallMessage'({call: input, message, allow_paid_stars, send_as}, context) {
    const {server, world, me, error} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    if(!call.messagesEnabled) {
      throw error('GROUPCALL_FORBIDDEN');
    }
    const fromPeer = send_as ? world.peerFromInput(me, send_as, error) : peerUser(me);
    const fromAdmin = !!(call.chat && canAdminister(call.chat, me, 'manage_call'));
    const {updatesFor} = gc.sendMessage(call, fromPeer, message, {allowPaidStars: allow_paid_stars, fromAdmin});
    return server.updates(me, updatesFor(me));
  },

  'phone.deleteGroupCallMessages'({call: input, messages}, context) {
    const {server, me, error} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    const canAdmin = !!(call.chat && canAdminister(call.chat, me, 'manage_call'));
    if(!canAdmin) {
      const targetIds = new Set((messages || []).map((id) => Number(id)));
      const hasOthers = (call.messages || []).some((m) => targetIds.has(m.id) && m.from_id?.user_id !== me);
      if(hasOthers) {
        throw error('MESSAGE_DELETE_FORBIDDEN');
      }
    }
    const {updatesFor} = gc.deleteMessages(call, messages);
    return server.updates(me, updatesFor(me));
  },

  'phone.deleteGroupCallParticipantMessages'({call: input, participant}, context) {
    const {server, world, me, error} = context;
    const gc = groupCallsOf(server);
    const call = callOf(input, context);
    if(call.chat) {
      requireManageCall(call.chat, me, error);
    }
    const targetPeer = world.peerFromInput(me, participant, error);
    const {updatesFor} = gc.deleteParticipantMessages(call, targetPeer);
    return server.updates(me, updatesFor(me));
  }
};
