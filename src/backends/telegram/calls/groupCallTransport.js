import {logger} from '@lib/logger';
import {BACKEND_EVENTS} from '@/backend/contract/events';
import {emitTelegramEvent} from '../events';
import {invokeTelegramManager} from '../transport';
import {
  createTelegramE2eManager,
  findInputGroupCallFromUpdates,
  isDirectGroupCallInput
} from './e2eSession';

const log = logger('TG-GROUP-CALL-TRANSPORT');
const LIVENESS_CHECK_INTERVAL_MS = 5000;
const MAX_CHAIN_WRITE_RETRIES = 5;

export function generateSelfVideo(source, audioSource) {
  if(!source) {
    return undefined;
  }
  return {
    _: 'groupCallParticipantVideo',
    pFlags: {},
    endpoint: '',
    source_groups: (source.sourceGroups || []).map((group) => ({
      _: 'groupCallParticipantVideoSourceGroup',
      semantics: group.semantics,
      sources: group.sources
    })),
    audio_source: audioSource
  };
}

function toDataJson(transport) {
  return {
    _: 'dataJSON',
    data: JSON.stringify(transport)
  };
}

export function createTelegramGroupCallTransport(context, sharedE2e) {
  const invoke = (manager, method, args = []) => invokeTelegramManager(manager, method, args, context);
  const e2e = sharedE2e || createTelegramE2eManager(
    (manager, method, args = [], callContext = context) => invokeTelegramManager(manager, method, args, callContext)
  );

  async function createGroup({e2e: isE2e = false, peerId, chatId, scheduleDate, title, rtmp = false} = {}) {
    if(isE2e) {
      const updates = await invoke('appCallsManager', 'createEmptyConferenceCall', []);
      const ref = findInputGroupCallFromUpdates(updates);
      if(!isDirectGroupCallInput(ref)) {
        throw new Error('createGroup(e2e): no inputGroupCall in createConferenceCall(flags=0) response');
      }
      return {id: ref.id, ref};
    }
    const targetChatId = chatId ?? peerId?.toChatId?.();
    const call = await invoke('appGroupCallsManager', 'createGroupCall', [targetChatId, scheduleDate, title, rtmp]);
    return {
      id: call.id,
      ref: {_: 'inputGroupCall', id: call.id, access_hash: call.access_hash},
      call
    };
  }

  function openFrameCrypto(options) {
    return e2e.openFrameCrypto(options, context);
  }

  async function joinGroup({
    callId,
    ref,
    channel = 'main',
    transport,
    muted,
    video,
    joinAsPeerId,
    e2eSessionId
  }) {
    const params = toDataJson(transport);
    const session = e2eSessionId ? e2e.getSession(e2eSessionId) : e2e.getSessionByCallId(callId);
    const joinArgs = session && channel === 'main' ? session.getJoinArgs() : undefined;
    let activeBlock = joinArgs?.e2eBlock;
    let update;
    for(let attempt = 0;; attempt++) {
      try {
        update = await invoke('appGroupCallsManager', 'joinGroupCall', [
          callId,
          params,
          {
            type: channel,
            isMuted: muted,
            joinVideo: video,
            joinAsPeerId,
            e2eCallInput: joinArgs?.e2eCallInput ?? ref,
            e2ePublicKey: joinArgs?.e2ePublicKey,
            e2eBlock: activeBlock
          }
        ]);
        break;
      } catch(err) {
        const msg = err?.type ?? (err instanceof Error ? err.message : String(err));
        const isChainRace = typeof msg === 'string' && msg.startsWith('CONF_WRITE_CHAIN_INVALID');
        if(!isChainRace || attempt >= MAX_CHAIN_WRITE_RETRIES - 1 || !joinArgs?.rebuildBlock) {
          throw err;
        }
        activeBlock = await joinArgs.rebuildBlock();
      }
    }
    const resolvedCallId = update?.resolvedCallId ?? callId;
    const resolvedCall = resolvedCallId !== undefined && resolvedCallId !== callId ?
      await invoke('appGroupCallsManager', 'getGroupCall', [resolvedCallId]) :
      undefined;
    if(session) {
      session.setCallId(resolvedCallId, resolvedCall);
    }
    const resolvedRef = resolvedCall && resolvedCall._ !== 'groupCallDiscarded' ?
      {_: 'inputGroupCall', id: resolvedCall.id, access_hash: resolvedCall.access_hash} :
      undefined;
    const parsedTransport = update?.params?.data ? JSON.parse(update.params.data) : {};
    return {
      callId: resolvedCallId,
      call: resolvedCall,
      ref: resolvedRef,
      transport: parsedTransport
    };
  }

  async function reloadGroupCall({callId}) {
    const session = e2e.getSessionByCallId(callId);
    if(session) {
      return session.reloadGroupCall();
    }
    return invoke('appGroupCallsManager', 'getGroupCallFull', [callId, true]);
  }

  async function inviteToGroup({callId, peerIds, video = false}) {
    if(!peerIds?.length) {
      return;
    }
    const session = e2e.getSessionByCallId(callId);
    if(session) {
      const input = session.groupCall && session.groupCall._ !== 'groupCallDiscarded' ?
        {_: 'inputGroupCall', id: session.groupCall.id, access_hash: session.groupCall.access_hash} :
        await invoke('appGroupCallsManager', 'getGroupCallInput', [callId]);
      return Promise.all(peerIds.map((userId) =>
        invoke('appCallsManager', 'inviteConferenceCallParticipant', [input, userId, !!video])
      ));
    }
    return invoke('appGroupCallsManager', 'inviteToGroupCall', [callId, peerIds]);
  }

  function sendGroupCallMessage(callId, options) {
    const session = e2e.getSessionByCallId(callId);
    if(session) {
      return session.sendEncryptedMessage(options?.message ?? options);
    }
    return invoke('appGroupCallsManager', 'sendGroupCallMessage', [callId, options]);
  }

  // The manager applies both changes optimistically, rolls them back on failure and announces them.
  async function updateParticipant({callId, participant, options = {}, selfVideoSource}) {
    if(!Object.keys(options).length) {
      return;
    }
    return invoke('appGroupCallsManager', 'editParticipant', [
      callId,
      participant,
      {...options, selfVideo: generateSelfVideo(selfVideoSource)}
    ]);
  }

  const leavePresentation = ({callId}) => invoke('appGroupCallsManager', 'leaveGroupCallPresentation', [callId]);

  /**
   * Monitors active local WebRTC sources on the existing 5 s cadence and emits
   * `BACKEND_EVENTS.GROUP_CALL_REJOIN_NEEDED` when the SFU drops a local source.
   */
  function watchGroupLiveness({callId, getActiveSources, isReady}) {
    let stopped = false;
    let pending;

    const check = async() => {
      if(stopped || (isReady && !isReady())) {
        return;
      }
      const sources = getActiveSources ? getActiveSources() : [];
      if(!sources.length) {
        return;
      }
      try {
        const seen = await invoke('appGroupCallsManager', 'checkGroupCall', [callId, sources]);
        if(stopped) {
          return;
        }
        const seenSources = new Set((seen || []).map((source) => source >>> 0));
        const missing = sources.filter((source) => !seenSources.has(source));
        if(missing.length) {
          log.warn('checkGroupCall: missing active sources', missing);
          emitTelegramEvent(BACKEND_EVENTS.GROUP_CALL_REJOIN_NEEDED, {callId, missing});
        }
      } catch(error) {
        log.warn('checkGroupCall liveness check failed', error);
      }
    };
    const checkOnce = () => pending ||= check().finally(() => {
      pending = undefined;
    });

    void checkOnce();
    const interval = setInterval(() => {
      void checkOnce();
    }, LIVENESS_CHECK_INTERVAL_MS);

    const stop = () => {
      if(stopped) {
        return;
      }
      stopped = true;
      clearInterval(interval);
    };
    return stop;
  }

  return {
    createGroup,
    openFrameCrypto,
    joinGroup,
    reloadGroupCall,
    inviteToGroup,
    sendGroupCallMessage,
    updateParticipant,
    leavePresentation,
    watchGroupLiveness
  };
}
