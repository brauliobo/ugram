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

export function createTelegramLivestreamTransport(context) {
  const invoke = (manager, method, args = []) => invokeTelegramManager(manager, method, args, context);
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
    let offDestroyed;
    try {
      offDestroyed = subscribeTelegramServicePortEvent('rtmpStreamDestroyed', (callId) => {
        emitTelegramEvent(BACKEND_EVENTS.LIVESTREAM_UPDATED, {callId, streamDestroyed: true});
      });
    } catch(err) {
      offTime();
      throw err;
    }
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

  async function joinLivestreamInner({peerId, callId: requestedCallId, rejoin = false}) {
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
        ]);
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
    const chat = await invoke('appProfileManager', 'getChatFull', [chatId]);
    if(telegramModel.peer.fullKind(chat) !== PeerFullKind.CHANNEL) {
      throw new Error('Not a chat');
    }
    const callId = chat.call?.id;
    if(!callId) {
      throw new Error('No call id');
    }
    const call = await invoke('appGroupCallsManager', 'getGroupCallFull', [callId]);
    if(!telegramModel.call.isGroupCall(call)) {
      throw new Error('Not a group call');
    }
    const ssrc = randomSsrc();
    const update = await invoke('appGroupCallsManager', 'joinGroupCall', [
      callId,
      createRtmpJoinDataJson(ssrc),
      {type: 'main'}
    ]);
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

  async function joinLivestream(options) {
    if(options.rejoin) {
      return joinLivestreamInner(options);
    }
    pendingJoins += 1;
    try {
      ensureSubscribed();
      return await joinLivestreamInner(options);
    } finally {
      pendingJoins -= 1;
      releaseSubscriptionsIfIdle();
    }
  }

  async function leaveLivestream({callId, discard = false, streamOnly = false}) {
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
    await invoke('appGroupCallsManager', 'hangUp', [callId, discard ? true : entry?.ssrc]);
  }

  async function getLivestreamState({callId, checkJoined = false}, triedRejoin = false) {
    const entry = sessions.get(String(callId));
    if(!entry || entry.leaving) {
      return {status: 'dead', channels: []};
    }
    const state = await invoke('appGroupCallsManager', 'fetchRtmpState', [entry.inputCall]);
    const channels = (state.channels || []).map((channel) => ({
      id: channel.channel,
      scale: channel.scale,
      lastTimestampMs: String(channel.last_timestamp_ms)
    }));
    if(!checkJoined) {
      return {
        status: channels.length === 0 ? 'dead' : 'alive',
        channels
      };
    }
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
      ]);
      return {status: 'alive', channels};
    } catch(e) {
      if(e?.type === 'GROUPCALL_JOIN_MISSING' && !triedRejoin) {
        try {
          await joinLivestream({callId, rejoin: true});
          return await getLivestreamState({callId, checkJoined: true}, true);
        } catch(err) {
          log.error('rejoinCall failed during dead-call check', err);
        }
      }
      return {status: 'dying', channels};
    }
  }

  function getLivestreamCredentials({peerId, revoke = false}) {
    return invoke('appGroupCallsManager', 'fetchRtmpUrl', [peerId, revoke]);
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
