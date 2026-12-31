import {IS_SAFARI} from '@environment/userAgent';
import safeAssign from '@helpers/object/safeAssign';
import throttle from '@helpers/schedulers/throttle';
import {logger} from '@lib/logger';
import CallInstanceBase from '@lib/calls/callInstanceBase';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import {getPttControllerPort} from '@lib/calls/ports';
import {e2eConferenceMethods} from '@lib/calls/groupCallInstance/e2eConference';
import {mediaAndParticipantsMethods} from '@lib/calls/groupCallInstance/mediaAndParticipants';
import backend, {BACKEND_EVENTS} from '@backend';

export default class GroupCallInstance extends CallInstanceBase {
  constructor(options) {
    super();
    // ssrc -> e2e user_id mapping. Populated from SFU signaling so the recv
    // RTCRtpScriptTransform knows who sent each frame for Ed25519 verify.
    this.e2eUserBySsrc = new Map();
    this.e2eChainOffsets = {0: 0, 1: 0};
    this.prevConferenceMembers = '';
    this.refreshingConferenceParticipants = false;
    this.lastChainPollAt = 0;
    this.lastParticipantsRefreshAt = 0;
    this.lastPollBailReason = '';
    this.recoveringConferenceSync = false;
    this.reportedBugAt = new Map();
    safeAssign(this, options);
    if(!this.log) {
      this.log = logger('GROUP-CALL');
    }
    if(!this.connections) {
      this.connections = {};
    }
    if(!this.isSpeakingMap) {
      this.isSpeakingMap = new Map();
    }
    this.pinnedSources = [];
    this.participantsSsrcs = new Map();
    this.hadAutoPinnedSources = new Set();
    this.ssrcRecoveryInterval = undefined;
    this.ssrcRecoveryInFlight = false;
    this.ssrcRejoinInFlight = false;
    this.nextEncryptedMessageId = -1;
    this.encryptedMessageIds = new Map();
    this.dispatchPinnedThrottled = throttle(() => {
      this.dispatchEvent('pinned', this.pinnedSource);
    }, 0, false);
    this.addEventListener('state', (state) => {
      if(state === GROUP_CALL_STATE.CLOSED) {
        this.cleanup();
      }
    });
    const createPtt = options?.createPttController || getPttControllerPort();
    this.pttController = createPtt({
      groupCall: this,
      ...(options?.pttOptions || {}),
      onTalkingChange: (isTalking) => {
        options?.pttOptions?.onTalkingChange?.(isTalking);
        this.dispatchEvent('ptt', {isTalking});
      }
    });
  }

  destroy() {
    this.cleanup();
  }

  cleanup() {
    if(this.pttController) {
      this.pttController.destroy();
      this.pttController = undefined;
    }
    this.stopE2eChainPolling();
    this.stopSsrcRecovery();
    if(this.onEncryptedGroupCallMessage) {
      backend.events.removeEventListener(BACKEND_EVENTS.GROUP_CALL_ENCRYPTED_MESSAGE, this.onEncryptedGroupCallMessage);
      this.onEncryptedGroupCallMessage = undefined;
    }
    if(this.e2e) {
      void this.e2e.terminate().catch(() => undefined);
      this.e2e = undefined;
    }
    super.cleanup();
  }

  get connectionState() {
    return this.connections?.main?.connection?.iceConnectionState;
  }

  get state() {
    const {connectionState} = this;
    if(connectionState === 'closed') {
      return GROUP_CALL_STATE.CLOSED;
    } else if(connectionState !== 'connected' && (!IS_SAFARI || connectionState !== 'completed')) {
      return GROUP_CALL_STATE.CONNECTING;
    } else {
      const {participant} = this;
      if(!participant) {
        return GROUP_CALL_STATE.MUTED;
      }
      if(!backend.model.call.canParticipantSelfUnmute(participant)) {
        return GROUP_CALL_STATE.MUTED_BY_ADMIN;
      } else if(backend.model.call.isParticipantMuted(participant)) {
        return GROUP_CALL_STATE.MUTED;
      } else {
        return GROUP_CALL_STATE.UNMUTED;
      }
    }
  }

  get participants() {
    return backend.calls.getCachedParticipants(this.id);
  }

  get isSharingScreen() {
    return !!this.connections.presentation;
  }

  get pinnedSource() {
    return this.pinnedSources[this.pinnedSources.length - 1];
  }

  get isMuted() {
    return this.state !== GROUP_CALL_STATE.UNMUTED;
  }

  get isPushToTalkTalking() {
    return Boolean(this.pttController?.isTalking);
  }

  get isClosing() {
    const {state} = this;
    return state === GROUP_CALL_STATE.CLOSED;
  }

  get streamManager() {
    return this.connections.main.streamManager;
  }

  get description() {
    return this.connections.main.description;
  }

  getElement(endpoint) {
    return super.getElement(endpoint);
  }

  tryAddTrack(options) {
    const {description} = this;
    const source = super.tryAddTrack(options);
    if(options.type === 'output') {
      const entry = description.getEntryBySource(+source);
      this.getParticipantByPeerId(entry.peerId).then((participant) => {
        if(participant) {
          backend.events.emit(BACKEND_EVENTS.GROUP_CALL_PARTICIPANT, {groupCallId: this.id, participant});
        }
      });
    }
    return source;
  }
}

Object.assign(
  GroupCallInstance.prototype,
  e2eConferenceMethods,
  mediaAndParticipantsMethods
);
