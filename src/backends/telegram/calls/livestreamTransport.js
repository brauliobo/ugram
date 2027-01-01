import {logger} from '@lib/logger';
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

const log = logger('TG-LIVESTREAM-TRANSPORT');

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

export function createTelegramLivestreamTransport(defaultContext = {}) {
  const invoke = (manager, method, args = [], context = defaultContext) => invokeTelegramManager(manager, method, args, context);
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
      emitTelegramEvent(BACKEND_EVENTS.LIVESTREAM_UPDATED, {callId, streamDestroyed: true});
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

  async function joinLivestreamInner({peerId, callId: requestedCallId, rejoin = false}, context = defaultContext) {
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
        ], context ?? existing.context);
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

    const chatId = peerId.toChatId();
    const chat = await invoke('appProfileManager', 'getChatFull', [chatId], context);
    if(telegramModel.peer.fullKind(chat) !== PeerFullKind.CHANNEL) {
      throw new Error('Not a chat');
    }
    const callId = chat.call?.id;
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
    const inputCall = {
      _: 'inputGroupCall',
      id: call.id,
      access_hash: call.access_hash
    };
    const isAdmin = telegramModel.peer.canDeleteChannel(chat);
    sessions.set(String(call.id), {
      call,
      inputCall,
      peerId,
      isAdmin,
      ssrc,
      context,
      lastKnownTime: '0'
    });
    return {
      callId: call.id,
      peerId,
      isAdmin,
      call,
      ref: inputCall
    };
  }

  async function joinLivestream(options, context = defaultContext) {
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

  async function leaveLivestream({callId, discard = false, streamOnly = false}, context = defaultContext) {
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
    await invoke('appGroupCallsManager', 'hangUp', [callId, discard ? true : entry?.ssrc], context ?? entry?.context);
  }

  async function fetchJoinedStreamState(entry, callContext, triedRejoin = false) {
    const state = await invoke('appGroupCallsManager', 'fetchRtmpState', [entry.inputCall], callContext);
    const channels = (state.channels || []).map((channel) => ({
      id: channel.channel,
      scale: channel.scale,
      lastTimestampMs: String(channel.last_timestamp_ms)
    }));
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
      if(e?.type === 'GROUPCALL_JOIN_MISSING' && !triedRejoin) {
        try {
          await joinLivestream({callId: entry.call.id, rejoin: true}, callContext);
          return await fetchJoinedStreamState(entry, callContext, true);
        } catch(err) {
          log.error('rejoinCall failed during dead-call check', err);
        }
      }
      return {status: 'dying', channels};
    }
  }

  async function getLivestreamState({callId, checkJoined = false}, context = defaultContext) {
    const entry = sessions.get(String(callId));
    if(!entry || entry.leaving) {
      return {status: 'dead', channels: []};
    }
    const callContext = context ?? entry.context;
    if(checkJoined) {
      return fetchJoinedStreamState(entry, callContext);
    }
    const state = await invoke('appGroupCallsManager', 'fetchRtmpState', [entry.inputCall], callContext);
    const channels = (state.channels || []).map((channel) => ({
      id: channel.channel,
      scale: channel.scale,
      lastTimestampMs: String(channel.last_timestamp_ms)
    }));
    return {
      status: channels.length === 0 ? 'dead' : 'alive',
      channels
    };
  }

  function getLivestreamCredentials({peerId, revoke = false}, context = defaultContext) {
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
