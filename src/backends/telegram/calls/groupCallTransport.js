import {logger} from '@lib/logger';
import {generateSelfVideo} from '@lib/calls/groupCallSignaling';
import {BACKEND_EVENTS} from '@/backend/contract/events';
import {emitTelegramEvent} from '../events';
import {invokeTelegramManager} from '../transport';

const log = logger('TG-GROUP-CALL-TRANSPORT');
const LIVENESS_CHECK_INTERVAL_MS = 5000;

export function createTelegramGroupCallTransport(context) {
  const invoke = (manager, method, args = []) => invokeTelegramManager(manager, method, args, context);

  async function updateParticipant({callId, participant, options = {}, selfVideoSource}) {
    if(!Object.keys(options).length) {
      return;
    }
    if(participant) {
      const isSelf = !!participant.pFlags?.self;
      const canSelfUnmute = !!participant.pFlags?.can_self_unmute;
      const muted = options.muted;
      if(muted !== undefined && isSelf) {
        if(muted) {
          participant.pFlags.muted = true;
        } else if(canSelfUnmute) {
          delete participant.pFlags.muted;
        }
      }
      if(options.raiseHand !== undefined) {
        if(options.raiseHand) {
          participant.raise_hand_rating = '1';
        } else {
          delete participant.raise_hand_rating;
        }
      }
      if(isSelf && options.videoStopped !== undefined) {
        if(options.videoStopped) {
          delete participant.video;
        } else if(selfVideoSource) {
          participant.video = generateSelfVideo(selfVideoSource);
        }
      }
    }
    return invoke('appGroupCallsManager', 'editParticipant', [callId, participant, options]);
  }

  async function leavePresentation({callId, participant}) {
    if(participant) {
      delete participant.presentation;
      void invoke('appGroupCallsManager', 'saveApiParticipant', [callId, participant]);
    }
    return invoke('appGroupCallsManager', 'leaveGroupCallPresentation', [callId]);
  }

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
    stop.checkNow = checkOnce;
    return stop;
  }

  return {
    updateParticipant,
    leavePresentation,
    watchGroupLiveness
  };
}
