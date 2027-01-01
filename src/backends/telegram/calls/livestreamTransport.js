import {nextRandomUint} from '@helpers/random';
import {RTMP_UNIFIED_CHANNEL_ID, RTMP_UNIFIED_QUALITY} from '@lib/calls/constants';
import {getRtmpStreamUrl} from '@lib/rtmp/url';
import {PeerFullKind} from '@backend/model';
import {BACKEND_EVENTS} from '@/backend/contract/events';
import telegramModel from '../model';
import {emitTelegramEvent} from '../events';
import {
  invokeTelegramManager,
  requireTelegramProxy,
  subscribeTelegramServicePortEvent
} from '../transport';

function randomSsrc() {
  return (Math.random() < 0.5 ? -1 : 1) * nextRandomUint(16);
}

function createRtmpJoinDataJson(ssrc) {
  return {
    _: 'dataJSON',
    data: JSON.stringify({
      fingerprints: [],
      pwd: '',
      ssrc,
      'ssrc-groups': [],
      ufrag: ''
    })
  };
}

const DEAD_STREAM_ERRORS = new Set([
  'GROUPCALL_INVALID',
  'GROUPCALL_FORBIDDEN'
]);
const DYING_PART_ERRORS = new Set([
  'GROUPCALL_JOIN_MISSING',
  'TIME_TOO_BIG',
  'TIME_INVALID'
]);

function isDeadStreamError(error) {
  return error?.message === 'Group call discarded' || DEAD_STREAM_ERRORS.has(error?.type);
}

function projectChannels(channels) {
  return (channels || []).map((channel) => ({
    id: channel.channel,
    scale: channel.scale,
    lastTimestampMs: String(channel.last_timestamp_ms)
  }));
}

export function createTelegramLivestreamTransport(context) {
  const invoke = (manager, method, args, context) => invokeTelegramManager(manager, method, args, context);
  const sessions = new Map();
  let pendingJoins = 0;
  let unsubscribeEvents = null;

  function ensureSubscribed() {
    if(unsubscribeEvents) {
      return;
    }
    const offTime = subscribeTelegramServicePortEvent('rtmpStreamTime', ({callId, time}) => {
      const entry = sessions.get(String(callId));
      if(entry) {
        entry.lastKnownTime = time;
      }
    });
    const offDestroyed = subscribeTelegramServicePortEvent('rtmpStreamDestroyed', (callId) => {
      if(!sessions.has(String(callId))) return;
      emitTelegramEvent(context, BACKEND_EVENTS.LIVESTREAM_UPDATED, {callId, streamDestroyed: true});
    });
    unsubscribeEvents = () => {
      offTime();
      offDestroyed();
    };
  }

  function releaseSubscriptionsIfIdle() {
    if(sessions.size === 0 && pendingJoins === 0 && unsubscribeEvents) {
      unsubscribeEvents();
      unsubscribeEvents = null;
    }
  }

  async function joinLivestreamInner({peerId, story, callId: requestedCallId, rejoin = false}, context) {
    if(rejoin) {
      const existing = sessions.get(String(requestedCallId));
      if(!existing || existing.leaving) {
        return;
      }
      if(existing.rejoinPromise) {
        return existing.rejoinPromise;
      }
      ensureSubscribed();
      const nextSsrc = randomSsrc();
      existing.rejoinPromise = (async() => {
        await invoke('appGroupCallsManager', 'joinGroupCall', [
          existing.call.id,
          createRtmpJoinDataJson(nextSsrc),
          {type: 'main'}
        ], context);
        existing.call = await invoke('appGroupCallsManager', 'getGroupCallFull', [existing.call.id], context);
        existing.ssrc = nextSsrc;
        return {
          callId: existing.call.id,
          peerId: existing.peerId,
          isAdmin: existing.isAdmin,
          call: existing.call,
          ref: existing.inputCall
        };
      })().finally(() => {
        existing.rejoinPromise = undefined;
      });
      return existing.rejoinPromise;
    }

    let chat;
    let callId;
    if(story) {
      const stream = telegramModel.story.liveStream(story);
      await invoke('appGroupCallsManager', 'saveGroupCall', [stream, peerId], context);
      callId = stream.id;
    } else {
      chat = await invoke('appProfileManager', 'getChatFull', [peerId.toChatId()], context);
      if(telegramModel.peer.fullKind(chat) !== PeerFullKind.CHANNEL) throw new Error('Not a chat');
      callId = chat.call?.id;
    }
    if(!callId) {
      throw new Error('No call id');
    }
    const call = await invoke('appGroupCallsManager', 'getGroupCallFull', [callId], context);
    if(!telegramModel.call.isGroupCall(call)) {
      throw new Error('Not a group call');
    }
    const ssrc = randomSsrc();
    const update = await invoke('appGroupCallsManager', 'joinGroupCall', [
      callId,
      createRtmpJoinDataJson(ssrc),
      {type: 'main'}
    ], context);
    const updateData = JSON.parse(update.params.data);
    if(updateData.rtmp !== true) {
      throw new Error('Not an rtmp call');
    }
    const latestCall = await invoke('appGroupCallsManager', 'getGroupCallFull', [callId], context);
    const inputCall = {
      _: 'inputGroupCall',
      id: latestCall.id,
      access_hash: latestCall.access_hash
    };
    const isAdmin = story ? !!latestCall.pFlags.creator : telegramModel.peer.canDeleteChannel(chat);
    sessions.set(String(latestCall.id), {
      call: latestCall,
      inputCall,
      peerId,
      isAdmin,
      ssrc,
      lastKnownTime: '0'
    });
    return {
      callId: latestCall.id,
      peerId,
      isAdmin,
      call: latestCall,
      ref: inputCall
    };
  }

  async function joinLivestream(options, context) {
    if(options.rejoin) {
      return joinLivestreamInner(options, context);
    }
    pendingJoins += 1;
    try {
      ensureSubscribed();
      return await joinLivestreamInner(options, context);
    } finally {
      pendingJoins -= 1;
      releaseSubscriptionsIfIdle();
    }
  }

  async function leaveLivestream({callId, discard = false, streamOnly = false}, context) {
    const key = String(callId);
    const entry = sessions.get(key);
    if(!streamOnly && entry) {
      entry.leaving = true;
    }
    await requireTelegramProxy('calls.leaveLivestream').serviceMessagePort.invoke('leaveRtmpCall', [callId, !streamOnly]);
    if(streamOnly) {
      return;
    }
    if(entry?.rejoinPromise) {
      await entry.rejoinPromise.catch(() => undefined);
    }
    sessions.delete(key);
    releaseSubscriptionsIfIdle();
    await invoke('appGroupCallsManager', 'hangUp', [callId, discard ? true : entry?.ssrc], context);
  }

  async function fetchRtmpStateSafe(entry, callContext, triedRejoin = false) {
    try {
      return await invoke('appGroupCallsManager', 'fetchRtmpState', [entry.inputCall], callContext);
    } catch(e) {
      if(isDeadStreamError(e)) {
        return {dead: true};
      }
      if(e?.type === 'GROUPCALL_JOIN_MISSING' && !triedRejoin) {
        await joinLivestream({callId: entry.call.id, rejoin: true}, callContext);
        return fetchRtmpStateSafe(entry, callContext, true);
      }
      if(e?.type === 'GROUPCALL_JOIN_MISSING') {
        return {dying: true};
      }
      throw e;
    }
  }

  async function fetchJoinedStreamState(entry, callContext, triedRejoin = false) {
    const state = await fetchRtmpStateSafe(entry, callContext, triedRejoin);
    if(state.dead) {
      return {status: 'dead', channels: []};
    }
    if(state.dying) {
      return {status: 'dying', channels: []};
    }
    const channels = projectChannels(state.channels);
    const unified = state.channels.find((it) => it.channel === RTMP_UNIFIED_CHANNEL_ID);
    if(!unified) {
      return {status: 'dead', channels};
    }
    try {
      const time = entry.lastKnownTime === '0' ? unified.last_timestamp_ms : entry.lastKnownTime;
      await invoke('appGroupCallsManager', 'fetchRtmpPart', [
        {
          _: 'inputGroupCallStream',
          call: entry.inputCall,
          video_channel: RTMP_UNIFIED_CHANNEL_ID,
          video_quality: RTMP_UNIFIED_QUALITY,
          scale: unified.scale,
          time_ms: time
        },
        state.dcId
      ], callContext);
      return {status: 'alive', channels};
    } catch(e) {
      if(isDeadStreamError(e)) {
        return {status: 'dead', channels};
      }
      if(e?.type === 'GROUPCALL_JOIN_MISSING' && !triedRejoin) {
        await joinLivestream({callId: entry.call.id, rejoin: true}, callContext);
        return fetchJoinedStreamState(entry, callContext, true);
      }
      if(DYING_PART_ERRORS.has(e?.type)) {
        return {status: 'dying', channels};
      }
      throw e;
    }
  }

  async function getLivestreamState({callId, checkJoined = false}, context) {
    const entry = sessions.get(String(callId));
    if(!entry || entry.leaving) {
      return {status: 'dead', channels: []};
    }
    if(checkJoined) {
      return fetchJoinedStreamState(entry, context);
    }
    const state = await fetchRtmpStateSafe(entry, context);
    if(state.dead) {
      return {status: 'dead', channels: []};
    }
    if(state.dying) {
      return {status: 'dying', channels: []};
    }
    const channels = projectChannels(state.channels);
    return {
      status: channels.length === 0 ? 'dead' : 'alive',
      channels
    };
  }

  function getLivestreamCredentials({peerId, revoke = false}, context) {
    return invoke('appGroupCallsManager', 'fetchRtmpUrl', [peerId, revoke], context);
  }

  function getLivestreamUrl({callId}) {
    const entry = sessions.get(String(callId));
    return entry ? getRtmpStreamUrl(entry.inputCall) : '';
  }

  return {
    joinLivestream,
    leaveLivestream,
    getLivestreamState,
    getLivestreamCredentials,
    getLivestreamUrl
  };
}
