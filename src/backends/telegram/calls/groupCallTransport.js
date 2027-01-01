import {logger} from '@lib/logger';
import {BACKEND_EVENTS} from '@/backend/contract/events';
import {emitTelegramEvent} from '../events';
import {invokeTelegramManager} from '../transport';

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

export function createTelegramGroupCallTransport(context) {
  const invoke = (manager, method, args = []) => invokeTelegramManager(manager, method, args, context);

  async function joinGroup({
    callId,
    ref,
    channel = 'main',
    transport,
    muted,
    video,
    joinAsPeerId,
    e2ePublicKey,
    e2eBlock,
    getE2eBlock
  }) {
    const params = toDataJson(transport);
    let activeBlock = e2eBlock;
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
            e2eCallInput: ref,
            e2ePublicKey,
            e2eBlock: activeBlock
          }
        ]);
        break;
      } catch(err) {
        const msg = err?.type ?? (err instanceof Error ? err.message : String(err));
        const isChainRace = typeof msg === 'string' && msg.startsWith('CONF_WRITE_CHAIN_INVALID');
        if(!isChainRace || attempt >= MAX_CHAIN_WRITE_RETRIES - 1 || !getE2eBlock) {
          throw err;
        }
        activeBlock = await getE2eBlock();
      }
    }
    const resolvedCallId = update?.resolvedCallId ?? callId;
    const resolvedCall = resolvedCallId !== undefined && resolvedCallId !== callId ?
      await invoke('appGroupCallsManager', 'getGroupCall', [resolvedCallId]) :
      undefined;
    const parsedTransport = update?.params?.data ? JSON.parse(update.params.data) : {};
    return {
      callId: resolvedCallId,
      call: resolvedCall,
      transport: parsedTransport
    };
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
    joinGroup,
    updateParticipant,
    leavePresentation,
    watchGroupLiveness
  };
}
