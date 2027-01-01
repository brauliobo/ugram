import {peerKey, peerUser} from './entities';
import {canAdminister, group, isChannel} from './groups';
import {buildRtmpStreamChunk} from './rtmpStream';

const registries = new WeakMap();
const SFU_FINGERPRINT = Array.from({length: 32}, (_, i) => (i + 16).toString(16).padStart(2, '0').toUpperCase()).join(':');

function bumpBlockMagic(localBytes) {
  const bytes = new Uint8Array(localBytes);
  if(bytes.length >= 4) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    view.setUint32(0, (view.getUint32(0, true) + 1) >>> 0, true);
  }
  return bytes;
}

/** Group call / voice chat state of one mock network. */
export function groupCallsOf(server) {
  let calls = registries.get(server);
  calls || registries.set(server, calls = new GroupCalls(server));
  return calls;
}

function videoObject(sourceGroups, endpoint = 'ep-video', audioSource, paused = false) {
  return {
    _: 'groupCallParticipantVideo',
    pFlags: {...(paused && {paused: true})},
    endpoint,
    source_groups: sourceGroups.map((g) => ({
      _: 'groupCallParticipantVideoSourceGroup',
      semantics: g.semantics,
      sources: (g.sources ?? g.ssrcs).map((s) => Number(s) | 0)
    })),
    ...(audioSource !== undefined && {audio_source: Number(audioSource) | 0})
  };
}

class GroupCalls {
  list = new Map();
  nextId = 8000001;
  nextSsrc = 50001;

  constructor(server) {
    this.server = server;
    this.world = server.world;
  }

  input(call, viewerId) {
    return {
      _: 'inputGroupCall',
      id: call.id,
      access_hash: this.world.accessHash(viewerId, call.id)
    };
  }

  find(input, viewerId, error) {
    if(input?._ === 'inputGroupCallInviteMessage') {
      const msg = this.world.account(viewerId).messages.find((m) => m.id === input.msg_id);
      const callId = msg?.action?.call_id;
      const call = callId !== undefined ? this.list.get(String(callId)) : undefined;
      if(!call) {
        throw error('GROUPCALL_INVALID');
      }
      return call;
    }
    if(input?._ === 'inputGroupCallSlug') {
      const call = [...this.list.values()].find((c) => c.inviteHash === input.slug);
      if(!call) {
        throw error('GROUPCALL_INVALID');
      }
      return call;
    }
    const call = input?._ === 'inputGroupCall' ? this.list.get(String(input.id)) : undefined;
    if(!call || String(input.access_hash) !== this.world.accessHash(viewerId, call.id)) {
      throw error('GROUPCALL_INVALID');
    }
    return call;
  }

  view(call, viewerId) {
    if(call.discarded) {
      return {
        _: 'groupCallDiscarded',
        id: call.id,
        access_hash: this.world.accessHash(viewerId, call.id),
        duration: call.duration ?? 0
      };
    }

    return {
      _: 'groupCall',
      pFlags: {
        ...(call.joinMuted && {join_muted: true}),
        can_change_join_muted: true,
        can_start_video: true,
        ...(call.conference && {conference: true}),
        ...(call.messagesEnabled && {messages_enabled: true}),
        can_change_messages_enabled: true,
        ...(call.subscribedUsers.has(viewerId) && {schedule_start_subscribed: true}),
        ...(call.creatorId === viewerId && {creator: true}),
        ...(call.rtmpStream && {rtmp_stream: true}),
        ...(call.recordStartDate && {record_video_active: true})
      },
      id: call.id,
      access_hash: this.world.accessHash(viewerId, call.id),
      default_send_as: call.senders?.get(viewerId),
      participants_count: call.participants.size,
      ...(call.title && {title: call.title}),
      ...(call.rtmpStream && {stream_dc_id: 2}),
      ...(call.recordStartDate && {record_start_date: call.recordStartDate}),
      ...(call.scheduleDate && {schedule_date: call.scheduleDate}),
      unmuted_video_limit: 5,
      version: call.version
    };
  }

  participantView(p, viewerId) {
    const isSelf = p.ownerId === viewerId;
    return {
      _: 'groupCallParticipant',
      pFlags: {
        ...(p.muted && {muted: true}),
        ...(p.left && {left: true}),
        ...(p.canSelfUnmute && {can_self_unmute: true}),
        ...(p.justJoined && {just_joined: true}),
        ...(p.mutedByYou && {muted_by_you: true}),
        ...(p.volumeByAdmin && {volume_by_admin: true}),
        ...(isSelf && {self: true}),
        ...(p.video && {video_joined: true})
      },
      peer: p.peer,
      date: p.date,
      source: Number(p.source) | 0,
      ...(p.volume !== undefined && {volume: p.volume}),
      ...(p.about && {about: p.about}),
      ...(p.raiseHandRating !== undefined && {raise_hand_rating: p.raiseHandRating}),
      ...(p.video && {video: p.video}),
      ...(p.presentation && {presentation: p.presentation})
    };
  }

  chatSyncUpdate(chat) {
    return isChannel(chat) ? {_: 'updateChannel', channel_id: chat.id} : {_: 'updateChat', chat_id: chat.id};
  }

  publishToChat(call, buildUpdates) {
    const members = call.chat ?
      call.chat.members :
      new Set([...[...call.participants.values()].map((p) => p.ownerId), ...call.invitedUsers]);
    for(const memberId of members) {
      for(const update of buildUpdates(memberId)) {
        this.world.publish(memberId, update);
      }
    }
  }

  create(chat, creatorId, {title, scheduleDate, rtmpStream} = {}) {
    group(chat);
    const id = this.nextId++;
    const call = {
      id,
      chat,
      creatorId,
      title,
      scheduleDate,
      rtmpStream: !!rtmpStream,
      rtmpLive: !!rtmpStream,
      rtmpTimestampMs: 5000,
      conference: false,
      joinMuted: false,
      messagesEnabled: true,
      recordStartDate: undefined,
      discarded: false,
      duration: 0,
      version: 1,
      inviteHash: `gc-${id}`,
      messages: [],
      nextMessageId: 1,
      participants: new Map(),
      activeSources: new Set(),
      subscribedUsers: new Set(),
      invitedUsers: new Set(),
      chains: {0: [], 1: []},
      inputFor: (viewerId) => this.input(call, viewerId)
    };
    this.list.set(String(id), call);
    chat.call = call;

    const action = scheduleDate ?
      {_: 'messageActionGroupCallScheduled', call: this.input(call, creatorId), schedule_date: scheduleDate} :
      {_: 'messageActionGroupCall', pFlags: {}, call: this.input(call, creatorId)};
    const sent = this.world.send(creatorId, chat.peer, {action});

    const updatesFor = (viewerId) => [
      {_: 'updateGroupCall', pFlags: {}, peer: chat.peer, call: this.view(call, viewerId)},
      this.chatSyncUpdate(chat)
    ];
    this.publishToChat(call, updatesFor);
    return {call, sent, updatesFor};
  }

  createConference(creatorId) {
    const id = this.nextId++;
    const call = {
      id,
      chat: undefined,
      creatorId,
      conference: true,
      rtmpStream: false,
      joinMuted: false,
      messagesEnabled: true,
      discarded: false,
      duration: 0,
      version: 1,
      inviteHash: `conf-${id}`,
      messages: [],
      nextMessageId: 1,
      participants: new Map(),
      activeSources: new Set(),
      subscribedUsers: new Set(),
      invitedUsers: new Set([creatorId]),
      chains: {0: [], 1: []},
      inputFor: (viewerId) => this.input(call, viewerId)
    };
    this.list.set(String(id), call);
    return call;
  }

  appendBlock(call, subChainId, localBytes, {relay = true, skipUserId} = {}) {
    const serverBlock = bumpBlockMagic(localBytes);
    const chain = call.chains[subChainId] ||= [];
    chain.push(serverBlock);
    const nextOffset = chain.length;
    if(relay) {
      const members = new Set([...[...call.participants.values()].map((p) => p.ownerId), ...call.invitedUsers]);
      for(const memberId of members) {
        if(memberId === skipUserId) continue;
        this.world.publish(memberId, {
          _: 'updateGroupCallChainBlocks',
          call: this.input(call, memberId),
          sub_chain_id: subChainId,
          blocks: [serverBlock],
          next_offset: nextOffset
        });
      }
    }
    return {serverBlock, nextOffset};
  }

  rtmpUrlFor(chat, revoke = false) {
    chat.rtmpKeySeq ??= 1;
    if(!chat.rtmpKey || revoke) {
      chat.rtmpKey = `rtmp-key-${chat.id}-${chat.rtmpKeySeq++}`;
    }
    return {url: 'rtmps://dc2-1.rtmp.t.me/s/', key: chat.rtmpKey};
  }

  streamChannels(call) {
    if(!call.rtmpLive || call.discarded) {
      return [];
    }
    return [{
      _: 'groupCallStreamChannel',
      channel: 1,
      scale: 0,
      last_timestamp_ms: String(call.rtmpTimestampMs)
    }];
  }

  readStreamPart(location, viewerId, error) {
    const call = this.find(location.call, viewerId, error);
    if(!call.rtmpLive || call.discarded) {
      throw error('TIME_TOO_BIG');
    }
    if(![...call.participants.values()].some((p) => p.ownerId === viewerId)) {
      throw error('GROUPCALL_JOIN_MISSING');
    }
    return buildRtmpStreamChunk();
  }

  sfuParams(data) {
    return {
      transport: {
        ufrag: data?.ufrag ? `sfu-${data.ufrag}` : 'sfu',
        pwd: 'sfu-password-of-24-chars',
        'rtcp-mux': true,
        fingerprints: [{hash: 'sha-256', fingerprint: SFU_FINGERPRINT, setup: 'active'}],
        candidates: [{
          foundation: '1',
          component: '1',
          protocol: 'udp',
          priority: '2122260223',
          ip: '192.0.2.30',
          port: '50000',
          type: 'host',
          generation: '0'
        }]
      },
      audio: {
        'payload-types': [{
          id: 111,
          name: 'opus',
          clockrate: 48000,
          channels: 2,
          parameters: {minptime: 10, useinbandfec: 1},
          'rtcp-fbs': []
        }],
        'rtp-hdrexts': []
      },
      video: {
        'payload-types': [{
          id: 96,
          name: 'VP8',
          clockrate: 90000,
          channels: 0,
          'rtcp-fbs': []
        }],
        'rtp-hdrexts': []
      }
    };
  }

  join(call, ownerId, joinAsPeer, {source, data, muted = true, videoStopped = true} = {}) {
    const audioSsrc = source ?? data?.ssrc ?? this.nextSsrc++;
    const key = peerKey(joinAsPeer);
    const existing = call.participants.get(key);
    const isAdmin = call.chat ? canAdminister(call.chat, ownerId, 'manage_call') : call.creatorId === ownerId;
    const canSelfUnmute = existing?.canSelfUnmute ?? (call.conference || !call.joinMuted || isAdmin);
    const videoGroups = !videoStopped && data?.['ssrc-groups']?.length ? data['ssrc-groups'] : undefined;
    const participant = {
      ownerId,
      peer: joinAsPeer,
      date: existing?.date ?? ++this.world.now,
      source: Number(audioSsrc) | 0,
      muted: canSelfUnmute ? !!muted : true,
      canSelfUnmute,
      justJoined: !existing,
      video: videoGroups ? videoObject(videoGroups, `video-${audioSsrc}`) : existing?.video,
      presentation: existing?.presentation
    };
    call.participants.set(key, participant);
    call.activeSources.add((Number(audioSsrc) | 0) >>> 0);
    ++call.version;

    const updatesFor = (viewerId) => [
      {
        _: 'updateGroupCallParticipants',
        call: this.input(call, viewerId),
        participants: [this.participantView(participant, viewerId)],
        version: call.version
      },
      {_: 'updateGroupCall', pFlags: {}, ...(call.chat && {peer: call.chat.peer}), call: this.view(call, viewerId)},
      ...(call.chat ? [this.chatSyncUpdate(call.chat)] : [])
    ];
    this.publishToChat(call, updatesFor);
    return {participant, updatesFor};
  }

  editParticipant(call, actorId, targetPeer, changes) {
    const key = peerKey(targetPeer);
    const p = call.participants.get(key);
    if(!p) {
      return undefined;
    }

    const isSelf = p.ownerId === actorId;
    if(changes.muted !== undefined) {
      if(isSelf) {
        if(changes.muted) {
          p.muted = true;
        } else if(p.canSelfUnmute) {
          p.muted = false;
          p.raiseHandRating = undefined;
        }
      } else if(changes.muted) {
        p.muted = true;
        p.canSelfUnmute = false;
        p.raiseHandRating = undefined;
      } else {
        p.canSelfUnmute = true;
        p.raiseHandRating = undefined;
      }
    }
    if(changes.canSelfUnmute !== undefined) {
      p.canSelfUnmute = !!changes.canSelfUnmute;
      if(p.canSelfUnmute) {
        p.raiseHandRating = undefined;
      }
    }
    if(changes.raiseHand !== undefined) {
      p.raiseHandRating = changes.raiseHand ? String(++this.world.now) : undefined;
    }
    if(changes.volume !== undefined) {
      p.volume = changes.volume;
    }
    if(changes.videoStopped !== undefined) {
      if(changes.videoStopped) {
        p.video = undefined;
      } else if(changes.video) {
        p.video = changes.video;
      }
    }
    if(changes.video && changes.videoStopped === undefined) {
      p.video = changes.video;
    }

    ++call.version;
    const updatesFor = (viewerId) => [{
      _: 'updateGroupCallParticipants',
      call: this.input(call, viewerId),
      participants: [this.participantView(p, viewerId)],
      version: call.version
    }];
    this.publishToChat(call, updatesFor);
    return {participant: p, updatesFor};
  }

  startVideo(call, peer, ssrc = this.nextSsrc) {
    if(ssrc === this.nextSsrc) {
      this.nextSsrc += 2;
    }
    const video = videoObject([{semantics: 'FID', sources: [ssrc, ssrc + 1]}], `video-${ssrc}`);
    return this.editParticipant(call, peer.user_id ?? peer.channel_id, peer, {video});
  }

  joinPresentation(call, targetPeer, data) {
    const key = peerKey(targetPeer);
    const p = call.participants.get(key);
    if(!p) {
      return undefined;
    }
    const audioSsrc = data?.ssrc ?? this.nextSsrc++;
    const groups = data?.['ssrc-groups']?.length ?
      data['ssrc-groups'] :
      [{semantics: 'FID', sources: [audioSsrc + 1, audioSsrc + 2]}];
    const sources = groups.map((g) => ({semantics: g.semantics, sources: g.sources ?? g.ssrcs}));
    p.presentation = videoObject(sources, `pres-${audioSsrc}`, audioSsrc);
    call.activeSources.add((Number(audioSsrc) | 0) >>> 0);
    ++call.version;

    const updatesFor = (viewerId) => [
      {
        _: 'updateGroupCallConnection',
        pFlags: {presentation: true},
        params: {_: 'dataJSON', data: JSON.stringify(this.sfuParams(data))}
      },
      {
        _: 'updateGroupCallParticipants',
        call: this.input(call, viewerId),
        participants: [this.participantView(p, viewerId)],
        version: call.version
      }
    ];
    this.publishToChat(call, updatesFor);
    return {participant: p, updatesFor};
  }

  leavePresentation(call, targetPeer) {
    const key = peerKey(targetPeer);
    const p = call.participants.get(key);
    if(!p) {
      return {updatesFor: () => []};
    }
    if(p.presentation?.audio_source !== undefined) {
      call.activeSources.delete(p.presentation.audio_source >>> 0);
    }
    p.presentation = undefined;
    ++call.version;

    const updatesFor = (viewerId) => [{
      _: 'updateGroupCallParticipants',
      call: this.input(call, viewerId),
      participants: [this.participantView(p, viewerId)],
      version: call.version
    }];
    this.publishToChat(call, updatesFor);
    return {updatesFor};
  }

  leave(call, targetPeer) {
    const key = peerKey(targetPeer);
    const p = call.participants.get(key);
    if(!p) {
      return {updatesFor: () => []};
    }
    call.participants.delete(key);
    call.activeSources.delete(p.source >>> 0);
    if(p.presentation?.audio_source !== undefined) {
      call.activeSources.delete(p.presentation.audio_source >>> 0);
    }
    ++call.version;

    const leftSnapshot = {...p, left: true};
    const updatesFor = (viewerId) => [
      {
        _: 'updateGroupCallParticipants',
        call: this.input(call, viewerId),
        participants: [this.participantView(leftSnapshot, viewerId)],
        version: call.version
      },
      {_: 'updateGroupCall', pFlags: {}, ...(call.chat && {peer: call.chat.peer}), call: this.view(call, viewerId)},
      ...(call.chat ? [this.chatSyncUpdate(call.chat)] : [])
    ];
    this.publishToChat(call, updatesFor);
    return {updatesFor};
  }

  discard(call, actorId) {
    call.discarded = true;
    call.duration = 10;
    call.participants.clear();
    call.activeSources.clear();
    if(call.chat) {
      call.chat.call = undefined;
      this.world.send(actorId, call.chat.peer, {
        action: {_: 'messageActionGroupCall', pFlags: {}, call: this.input(call, actorId), duration: call.duration}
      });
    }

    const updatesFor = (viewerId) => [
      {_: 'updateGroupCall', pFlags: {}, ...(call.chat && {peer: call.chat.peer}), call: this.view(call, viewerId)},
      ...(call.chat ? [this.chatSyncUpdate(call.chat)] : [])
    ];
    this.publishToChat(call, updatesFor);
    return {updatesFor};
  }

  startScheduled(call) {
    call.scheduleDate = undefined;
    ++call.version;
    const updatesFor = (viewerId) => [
      {_: 'updateGroupCall', pFlags: {}, peer: call.chat.peer, call: this.view(call, viewerId)},
      this.chatSyncUpdate(call.chat)
    ];
    this.publishToChat(call, updatesFor);
    return {updatesFor};
  }

  /** Simulates the SFU dropping a participant's local SSRC (connection loss). */
  dropSource(call, source) {
    call.activeSources.delete(Number(source) >>> 0);
  }

  /** Simulates the server dropping a participant so stream fetches answer GROUPCALL_JOIN_MISSING until rejoin. */
  dropViewer(call, ownerId) {
    for(const [key, participant] of [...call.participants]) {
      if(participant.ownerId !== ownerId) continue;
      call.participants.delete(key);
      call.activeSources.delete(participant.source >>> 0);
      if(participant.presentation?.audio_source !== undefined) {
        call.activeSources.delete(participant.presentation.audio_source >>> 0);
      }
    }
  }

  peerViewsFor(call, viewerId) {
    const participants = [...call.participants.values()].map((p) => {
      const view = this.participantView(p, viewerId);
      const {just_joined: _, ...pFlags} = view.pFlags;
      return {...view, pFlags};
    });
    const {users, chats} = this.world.peersIn(viewerId, participants);
    return {participants, users, chats};
  }

  defaultPeerFor(call, userId) {
    return call.chat.defaultJoinAs?.get(userId) ?? peerUser(userId);
  }

  publishToParticipants(call, buildUpdates) {
    const memberIds = new Set([...call.participants.values()].map((p) => p.ownerId));
    for(const memberId of memberIds) {
      for(const update of buildUpdates(memberId)) {
        this.world.publish(memberId, update);
      }
    }
  }

  sendMessage(call, fromPeer, message, {allowPaidStars, fromAdmin} = {}) {
    call.messages ??= [];
    call.nextMessageId ??= 1;
    const id = call.nextMessageId++;
    const msg = {
      _: 'groupCallMessage',
      pFlags: {...(fromAdmin && {from_admin: true})},
      id,
      from_id: fromPeer,
      date: ++this.world.now,
      message,
      ...(allowPaidStars ? {paid_message_stars: String(allowPaidStars)} : {})
    };
    call.messages.push(msg);
    const updatesFor = (viewerId) => [{
      _: 'updateGroupCallMessage',
      call: this.input(call, viewerId),
      message: msg
    }];
    this.publishToParticipants(call, updatesFor);
    return {msg, updatesFor};
  }

  deleteMessages(call, messageIds) {
    const targetIds = new Set((messageIds || []).map((id) => Number(id)));
    call.messages ??= [];
    const deletedIds = call.messages.filter((m) => targetIds.has(m.id)).map((m) => m.id);
    if(!deletedIds.length) {
      return {deletedIds: [], updatesFor: () => []};
    }
    const deletedSet = new Set(deletedIds);
    call.messages = call.messages.filter((m) => !deletedSet.has(m.id));
    const updatesFor = (viewerId) => [{
      _: 'updateDeleteGroupCallMessages',
      call: this.input(call, viewerId),
      messages: deletedIds
    }];
    this.publishToParticipants(call, updatesFor);
    return {deletedIds, updatesFor};
  }

  deleteParticipantMessages(call, targetPeer) {
    const targetKey = peerKey(targetPeer);
    call.messages ??= [];
    const deletedIds = call.messages.filter((m) => peerKey(m.from_id) === targetKey).map((m) => m.id);
    return this.deleteMessages(call, deletedIds);
  }
}
