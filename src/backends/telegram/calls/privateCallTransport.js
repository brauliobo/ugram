import {gunzipSync, gzipSync} from 'fflate';
import bytesCmpConstTime from '@helpers/bytes/bytesCmpConstTime';
import {emojiFromCodePoints} from '@vendor/emoji';
import {logger} from '@lib/logger';
import getCallProtocol from './p2P/getCallProtocol';
import P2PEncryptor from './p2P/p2PEncryptor';
import ByteBuf from './p2P/byteBuf';
import {isSctpPacket, SctpSignaling} from './p2P/sctpSignaling';
import {decodeSignal, encodeSignal} from './signalingCodec';
import {BACKEND_EVENTS} from '@/backend/contract/events';
import {CallDiscardReason} from '@/backend/model/kinds';
import {DISCARD_REASON_MAP} from '../model/call';
import {emitTelegramEvent} from '../events';
import {addTelegramRootScopeListener, invokeTelegramManager, requireTelegramProxy} from '../transport';

const log = logger('TG-CALL-TRANSPORT');

const DISCARD_REASON_TO_TL = Object.freeze(Object.fromEntries(
  Object.entries(DISCARD_REASON_MAP).map(([tl, reason]) => [reason, tl])
));

function toTlDiscardReason(reason) {
  const tl = DISCARD_REASON_TO_TL[reason];
  if(!tl) {
    throw new Error(`Unknown call discard reason "${reason}"`);
  }
  return {_: tl};
}

function fromTlDiscardReason(reason) {
  if(!reason) {
    return CallDiscardReason.HANGUP;
  }
  const neutral = DISCARD_REASON_MAP[reason._];
  if(!neutral) {
    throw new Error(`Unknown call discard reason "${reason._}"`);
  }
  return neutral;
}

function feedbackRequest(call) {
  if(!call?.pFlags?.need_debug && !call?.pFlags?.need_rating) return;
  return {
    feedbackId: call.id,
    needsDebug: !!call.pFlags.need_debug,
    needsRating: !!call.pFlags.need_rating,
    video: !!call.pFlags.video
  };
}

function getCustomParam(call, key) {
  const customParameters = call?.custom_parameters;
  if(customParameters?._ !== 'dataJSON') {
    return undefined;
  }
  try {
    return JSON.parse(customParameters.data)?.[key];
  } catch{
    return undefined;
  }
}

function buildMediaConfig(call) {
  const connections = (call?.connections || [])
    .filter((connection) => connection._ === 'phoneConnectionWebrtc')
    .map((connection) => ({
      ip: connection.ip,
      ipv6: connection.ipv6,
      port: +connection.port,
      username: connection.username,
      password: connection.password,
      isTurn: !!connection.pFlags?.turn,
      isStun: !!connection.pFlags?.stun
    }));
  const isP2p = !!call?.pFlags?.p2p_allowed;
  return {
    connections,
    iceTransportPolicy: isP2p ? 'all' : 'relay',
    initialVideo: !!call?.pFlags?.video
  };
}

/**
 * Page-side Telegram 1:1 call signaling transport.
 * Owns DH key exchange, commitment & fingerprint verification, P2PEncryptor,
 * SCTP/gzip framing, localCallId <-> serverCallId mapping, and cancel-during-start/accept.
 */
export function createTelegramPrivateCallTransport(context) {
  const byLocalId = new Map();
  const serverToLocal = new Map();
  let nextLocalSeq = 0;

  const invoke = (manager, method, args = []) => invokeTelegramManager(manager, method, args, context);

  function resolveEntry(callId) {
    return byLocalId.get(callId) || byLocalId.get(serverToLocal.get(callId));
  }

  function bindServerId(entry, serverId) {
    if(serverId === undefined || serverId === null) {
      return;
    }
    if(entry.serverId !== undefined && entry.serverId !== serverId) {
      serverToLocal.delete(entry.serverId);
    }
    entry.serverId = serverId;
    serverToLocal.set(serverId, entry.localId);
  }

  // Failed on our side: close the call screen first, then tell the server.
  function fail(entry, reason) {
    emitTelegramEvent(context, BACKEND_EVENTS.CALL_ENDED, {callId: entry.localId, reason});
    return end({callId: entry.localId, reason});
  }

  function cleanupEntry(entry) {
    byLocalId.delete(entry.localId);
    if(entry.serverId !== undefined) {
      serverToLocal.delete(entry.serverId);
    }
  }

  async function sendSignalingRaw(entry, packet) {
    if(entry.serverId === undefined) {
      return;
    }
    await invoke('appCallsManager', 'sendSignalingData', [
      entry.serverId,
      packet instanceof Uint8Array ? packet : new Uint8Array(packet)
    ]);
  }

  async function drainSctp(entry) {
    if(!entry.sctp) {
      return;
    }
    for(const packet of entry.sctp.drainPackets()) {
      await sendSignalingRaw(entry, packet);
    }
  }

  function prepareReadyAndEmit(entry, call) {
    if(entry.ready || entry.ended) {
      return;
    }
    entry.ready = true;
    entry.call = call;
    void invoke('appCallsManager', 'getCallConfig', []).catch((error) => {
      log.warn('getCallConfig', error);
    });
    entry.encryptor = new P2PEncryptor(entry.isOutgoing, entry.encryptionKey);
    entry.sctp = getCustomParam(call, 'network_signaling_nosctp') ? undefined : new SctpSignaling();
    const mediaConfig = buildMediaConfig(call);
    emitTelegramEvent(context, BACKEND_EVENTS.CALL_READY, {
      callId: entry.localId,
      mediaConfig
    });
    void processDecryptQueue(entry);
  }

  async function processDecryptQueue(entry) {
    const {encryptor} = entry;
    if(!encryptor) {
      log.warn('got encrypted signaling data before the encryption key');
      return;
    }
    if(!entry.decryptQueue.length) {
      return;
    }
    const queue = entry.decryptQueue.slice();
    entry.decryptQueue.length = 0;
    for(const data of queue) {
      const incoming = ByteBuf.wrap(data);
      const bodies = entry.sctp && isSctpPacket(incoming) ? entry.sctp.receive(incoming) : [incoming];
      for(const body of bodies) {
        const decryptedData = await encryptor.decryptRawPacket(body);
        if(!decryptedData) {
          continue;
        }
        const payload = decryptedData[0] === 0x1F && decryptedData[1] === 0x8B ?
          gunzipSync(decryptedData) : decryptedData;
        const str = new TextDecoder().decode(payload);
        let signalingData;
        try {
          signalingData = JSON.parse(str);
        } catch(err) {
          log.error('wrong signaling data', str);
          emitTelegramEvent(context, BACKEND_EVENTS.CALL_INCOMPATIBLE, {
            callId: entry.localId,
            peerId: entry.peerId
          });
          continue;
        }
        const signal = decodeSignal(signalingData);
        if(signal) {
          emitTelegramEvent(context, BACKEND_EVENTS.CALL_SIGNAL, {
            callId: entry.localId,
            signal
          });
        }
      }
    }
    await drainSctp(entry);
  }

  async function onCallUpdate(call) {
    let entry = resolveEntry(call.id);
    if(entry) {
      entry.call = call;
    }
    switch(call._) {
      case 'phoneCallDiscarded': {
        if(!entry) {
          break;
        }
        entry.ended = true;
        const reason = fromTlDiscardReason(call.reason);
        const localId = entry.localId;
        emitTelegramEvent(context, BACKEND_EVENTS.CALL_ENDED, {
          callId: localId,
          reason,
          feedback: feedbackRequest(call)
        });
        cleanupEntry(entry);
        break;
      }
      case 'phoneCallAccepted': {
        if(!entry || entry.ended) {
          break;
        }
        emitTelegramEvent(context, BACKEND_EVENTS.CALL_CONNECTING, {callId: entry.localId});
        const dh = entry.dh;
        try {
          const {key, key_fingerprint} = await invoke('appCallsManager', 'computeKey', [call.g_b, dh.a, dh.p]);
          if(entry.ended) {
            break;
          }
          const phonePhoneCall = await invoke('appCallsManager', 'confirmCall', [
            entry.serverId,
            entry.protocol,
            dh.g_a,
            key_fingerprint
          ]);
          entry.encryptionKey = key;
          await invoke('appCallsManager', 'savePhonePhoneCall', [phonePhoneCall]);
          if(entry.ended) {
            break;
          }
          prepareReadyAndEmit(entry, phonePhoneCall.phone_call);
        } catch(err) {
          log.error('confirmCall error', err);
          await fail(entry, 'hangup');
        }
        break;
      }
      case 'phoneCallRequested': {
        if(!entry) {
          const localId = `tg-call-${++nextLocalSeq}`;
          entry = {
            localId,
            serverId: call.id,
            peerId: call.admin_id,
            isOutgoing: false,
            video: !!call.pFlags?.video,
            protocol: getCallProtocol(),
            call,
            decryptQueue: [],
            ended: false,
            ready: false
          };
          byLocalId.set(localId, entry);
          serverToLocal.set(call.id, localId);
          emitTelegramEvent(context, BACKEND_EVENTS.CALL_INCOMING, {
            callId: localId,
            peerId: call.admin_id,
            video: entry.video
          });
          void invoke('appCallsManager', 'receivedCall', [call.id]).catch((error) => {
            log.warn('receivedCall', error);
            if(!entry.ended) {
              void fail(entry, 'disconnect');
            }
          });
        }
        break;
      }
      case 'phoneCall': {
        // `dh.g_a` is what getEmojisFingerprint hashes into the emoji SAS — the only
        // human-verifiable MITM defence of the call — so a server-relayed value must
        // never land there before it is checked against the commitment, and a failed
        // check has to be fatal instead of leaving a poisoned value behind.
        // `dh.g_a` being set already means there is nothing to accept (the caller
        // generated its own), and the in-flight flag closes the window that the two
        // awaits below open for a second, forged update.
        if(!entry || entry.ended || entry.encryptionKey || entry.dh?.g_a || entry.isVerifyingPeerG_a) {
          break;
        }
        entry.isVerifyingPeerG_a = true;
        const dh = entry.dh;
        const g_a = call.g_a_or_b;
        const g_a_hash = await requireTelegramProxy('calls.invokeCrypto').invokeCrypto('sha256', g_a);
        if(!bytesCmpConstTime(dh.g_a_hash, g_a_hash)) {
          log.error('Incorrect g_a_hash');
          await fail(entry, 'disconnect');
          break;
        }
        let key, key_fingerprint;
        try {
          ({key, key_fingerprint} = await invoke('appCallsManager', 'computeKey', [g_a, dh.b, dh.p]));
        } catch(err) {
          log.error('computeKey failed (invalid DH public value)', err);
          await fail(entry, 'disconnect');
          break;
        }
        if(call.key_fingerprint !== key_fingerprint) {
          log.error('Incorrect key fingerprint');
          await fail(entry, 'disconnect');
          break;
        }
        // Authenticated against both the commitment and the key fingerprint — only
        // now may it drive the SAS.
        entry.dh.g_a = g_a;
        entry.encryptionKey = key;
        if(!entry.ended) {
          prepareReadyAndEmit(entry, call);
        }
        break;
      }
    }
  }

  function onCallSignaling({callId, data}) {
    const entry = resolveEntry(callId);
    if(!entry || entry.ended) {
      return;
    }
    entry.decryptQueue.push(data);
    void processDecryptQueue(entry);
  }

  addTelegramRootScopeListener('call_update', onCallUpdate, undefined, context);
  addTelegramRootScopeListener('call_signaling', onCallSignaling, undefined, context);

  async function getPeerSupport({peerId}) {
    const fullInfo = await invoke('appProfileManager', 'getProfile', [peerId]);
    return fullInfo && {video: !!fullInfo.pFlags?.video_calls_available};
  }

  function start({peerId, video = false}) {
    const localId = `tg-call-${++nextLocalSeq}`;
    const entry = {
      localId,
      serverId: undefined,
      peerId,
      isOutgoing: true,
      video: !!video,
      protocol: getCallProtocol(),
      call: undefined,
      decryptQueue: [],
      ended: false,
      ready: false,
      pendingEnd: undefined
    };
    byLocalId.set(localId, entry);

    void (async() => {
      try {
        void invoke('appCallsManager', 'getCallConfig', []).catch((error) => {
          log.warn('getCallConfig', error);
        });
        const dh = await invoke('appCallsManager', 'generateDh', []);
        if(entry.ended) {
          cleanupEntry(entry);
          return;
        }
        entry.dh = dh;
        const phoneCall = await invoke('appCallsManager', 'requestCall', [
          peerId,
          entry.protocol,
          dh.g_a_hash,
          video
        ]);
        bindServerId(entry, phoneCall.id);
        entry.call = phoneCall;
        if(entry.ended) {
          const pending = entry.pendingEnd || {reason: 'hangup', duration: 0, hadVideo: !!video};
          cleanupEntry(entry);
          await invoke('appCallsManager', 'discardCall', [
            phoneCall.id,
            pending.duration || 0,
            toTlDiscardReason(pending.reason),
            !!pending.hadVideo
          ]);
          return;
        }
        emitTelegramEvent(context, BACKEND_EVENTS.CALL_RINGING, {callId: localId, peerId});
      } catch(err) {
        log.error('outgoing call DH/setup error', err);
        if(!entry.ended) {
          entry.ended = true;
          cleanupEntry(entry);
          emitTelegramEvent(context, BACKEND_EVENTS.CALL_ENDED, {callId: localId, reason: 'hangup'});
        }
      }
    })();

    return {callId: localId};
  }

  async function announceCall(callId) {
    const call = await invoke('appCallsManager', 'getCall', [callId]);
    if(call) {
      await onCallUpdate(call);
    }
  }

  async function accept({callId}) {
    const entry = resolveEntry(callId);
    if(!entry || entry.ended) {
      return;
    }
    const g_a_hash = entry.call?.g_a_hash;
    try {
      const dh = await invoke('appCallsManager', 'generateDh', []);
      if(entry.ended) {
        return;
      }
      entry.dh = {
        g_a_hash,
        b: dh.a,
        g_b: dh.g_a,
        g_b_hash: dh.g_a_hash,
        p: dh.p
      };
      const phonePhoneCall = await invoke('appCallsManager', 'acceptCall', [
        entry.serverId,
        entry.protocol,
        entry.dh.g_b
      ]);
      if(entry.ended) {
        return;
      }
      await invoke('appCallsManager', 'savePhonePhoneCall', [phonePhoneCall]);
    } catch(err) {
      log.error('accept call error', err);
      if(!entry.ended) {
        await fail(entry, 'hangup');
      }
    }
  }

  async function end({callId, reason = 'hangup', duration = 0, hadVideo = false}) {
    const entry = resolveEntry(callId);
    if(!entry) {
      return;
    }
    if(entry.ended) {
      return;
    }
    entry.ended = true;
    const serverId = entry.serverId;
    if(serverId === undefined) {
      // Cancelled while start() is still in flight; discard once requestCall resolves.
      entry.pendingEnd = {reason, duration, hadVideo};
      return;
    }
    cleanupEntry(entry);
    const discarded = await invoke('appCallsManager', 'discardCall', [
      serverId,
      duration,
      toTlDiscardReason(reason),
      hadVideo
    ]);
    return feedbackRequest(discarded);
  }

  async function sendSignal({callId, signal}) {
    const entry = resolveEntry(callId);
    if(!entry || entry.ended || !entry.encryptor) {
      return;
    }
    const json = JSON.stringify(encodeSignal(signal));
    const gzipped = gzipSync(new TextEncoder().encode(json));
    const {bytes} = await entry.encryptor.encryptRawPacket(gzipped);
    if(entry.sctp) {
      const packet = entry.sctp.wrapPayload(ByteBuf.wrap(bytes));
      if(packet) {
        await sendSignalingRaw(entry, packet);
      }
      await drainSctp(entry);
    } else {
      await sendSignalingRaw(entry, bytes);
    }
  }

  function encodeSignalPayload({signal}) {
    return JSON.stringify(encodeSignal(signal));
  }

  function decodeSignalPayload({payload}) {
    return decodeSignal(JSON.parse(payload));
  }

  async function sendDebugReport({feedbackId, report, states}) {
    const data = {call: String(feedbackId), ...report};
    const accepted = await invoke('appCallsManager', 'saveCallDebug', [feedbackId, data]);
    if(accepted === false) {
      const bytes = gzipSync(new TextEncoder().encode(JSON.stringify({data, states})));
      await invoke('appCallsManager', 'saveCallLog', [feedbackId, new Blob([bytes], {type: 'application/gzip'})]);
    }
  }

  function getVerificationEmojis({callId}) {
    const entry = resolveEntry(callId);
    if(!entry) {
      return Promise.resolve(undefined);
    }
    if(entry.emojisFingerprint) {
      return Promise.resolve(entry.emojisFingerprint);
    }
    if(entry.getEmojisFingerprintPromise) {
      return entry.getEmojisFingerprintPromise;
    }
    if(!entry.encryptionKey || !entry.dh?.g_a) {
      return Promise.resolve(undefined);
    }
    return entry.getEmojisFingerprintPromise = requireTelegramProxy('calls.invokeCrypto').invokeCrypto('get-emojis-fingerprint', entry.encryptionKey, entry.dh.g_a).then((codePoints) => {
      entry.getEmojisFingerprintPromise = undefined;
      return entry.emojisFingerprint = codePoints.map((codePoints) => emojiFromCodePoints(codePoints));
    });
  }

  return {
    getPeerSupport,
    start,
    announceCall,
    accept,
    end,
    sendSignal,
    encodeSignalPayload,
    decodeSignalPayload,
    sendDebugReport,
    getVerificationEmojis
  };
}
