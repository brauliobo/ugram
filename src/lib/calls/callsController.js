import {getCallAudioAssetPort} from '@lib/calls/ports';
import {MOUNT_CLASS_TO} from '@config/debug';
import IS_CALL_SUPPORTED from '@environment/callSupport';
import IS_CONFERENCE_CALL_SUPPORTED from '@environment/conferenceCallSupport';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import insertInDescendSortedArray from '@helpers/array/insertInDescendSortedArray';
import EventListenerBase from '@helpers/eventListenerBase';
import {logger} from '@lib/logger';
import CallInstance from '@lib/calls/callInstance';
import CALL_STATE from '@lib/calls/callState';
import backend, {BACKEND_EVENTS} from '@backend';
import {CallDiscardReason} from '@backend/model';

const CALL_REQUEST_TIMEOUT = 45e3;

export class CallsController extends EventListenerBase {
  construct(options = {}) {
    this.log = logger('CC');
    if(!IS_CALL_SUPPORTED) {
      return;
    }
    this.audioAsset = options.audioAsset || (options.getAudioAsset || getCallAudioAssetPort())();
    this.instances = new Map();
    this.sortedInstances = [];
    this.unsubscribes?.forEach((unsub) => unsub());
    this.unsubscribes = [
      backend.events.on(BACKEND_EVENTS.CALL_INCOMING, ({callId, peerId}) => {
        if(this.instances.has(callId)) {
          return;
        }
        const instance = this.createCallInstance({
          id: callId,
          isOutgoing: false,
          interlocutorUserId: peerId
        });
        this.registerInstance(instance);
        instance.overrideConnectionState(CALL_STATE.PENDING);
        instance.setHangUpTimeout(CALL_REQUEST_TIMEOUT, 'missed');
      }),
      backend.events.on(BACKEND_EVENTS.CALL_RINGING, ({callId}) => {
        const instance = this.instances.get(callId);
        if(!instance || instance.isClosing) {
          return;
        }
        instance.overrideConnectionState(CALL_STATE.PENDING);
        instance.setHangUpTimeout(CALL_REQUEST_TIMEOUT, 'hangup');
      }),
      backend.events.on(BACKEND_EVENTS.CALL_CONNECTING, ({callId}) => {
        const instance = this.instances.get(callId);
        if(!instance || instance.isClosing) {
          return;
        }
        instance.overrideConnectionState(CALL_STATE.EXCHANGING_KEYS);
      }),
      backend.events.on(BACKEND_EVENTS.CALL_READY, ({callId, mediaConfig}) => {
        const instance = this.instances.get(callId);
        if(!instance || instance.isClosing) {
          return;
        }
        instance.onCallReady(mediaConfig);
      }),
      backend.events.on(BACKEND_EVENTS.CALL_SIGNAL, ({callId, signal}) => {
        const instance = this.instances.get(callId);
        if(!instance || instance.isClosing) {
          return;
        }
        instance.onCallSignal(signal);
      }),
      backend.events.on(BACKEND_EVENTS.CALL_ENDED, ({callId, reason, needsDebug}) => {
        const instance = this.instances.get(callId);
        if(!instance) {
          return;
        }
        if(needsDebug && backend.supports('calls.debugReport')) {
          const debug = instance.getDebugInfo?.();
          if(debug) {
            void backend.calls.sendDebugReport({callId, report: debug}).catch((error) => {
              this.log.warn('sendDebugReport', error);
            });
          }
        }
        if(reason === CallDiscardReason.MIGRATE_CONFERENCE && IS_CONFERENCE_CALL_SUPPORTED) {
          this.migrateToConference(instance);
          return;
        }
        void instance.hangUp(reason, true);
      }),
      backend.events.on(BACKEND_EVENTS.CALL_INCOMPATIBLE, ({callId, peerId}) => {
        void this.instances.get(callId)?.hangUp('disconnect');
        this.dispatchEvent('incompatible', peerId);
      })
    ];
  }

  destroy() {
    this.unsubscribes?.forEach((unsub) => unsub());
    this.unsubscribes = [];
  }

  get currentCall() {
    return this.sortedInstances?.[0];
  }

  getCallByUserId(userId) {
    for(const [, instance] of this.instances) {
      if(instance.interlocutorUserId === userId) {
        return instance;
      }
    }
  }

  registerInstance(call) {
    const hasCurrent = !!this.currentCall;
    this.instances.set(call.id, call);
    this.dispatchEvent('instance', {instance: call, hasCurrent});
  }

  createCallInstance(options) {
    const call = new CallInstance(Object.assign({}, options));
    call.addEventListener('state', (state) => {
      const currentCall = this.currentCall;
      if(state === CALL_STATE.CLOSED) {
        this.instances.delete(call.id);
        indexOfAndSplice(this.sortedInstances, call);
      } else {
        insertInDescendSortedArray(this.sortedInstances, call, 'sortIndex');
      }
      if(state === CALL_STATE.EXCHANGING_KEYS) {
        call.wasTryingToJoin = true;
      }
      const hasConnected = call.connectedAt !== undefined;
      if(state === CALL_STATE.EXCHANGING_KEYS || (state === CALL_STATE.CONNECTING && hasConnected)) {
        call.setHangUpTimeout(CALL_REQUEST_TIMEOUT, 'disconnect');
      } else {
        call.clearHangUpTimeout();
      }
      if(currentCall === call || !currentCall) {
        if(state === CALL_STATE.CLOSED) {
          if(!call.isOutgoing && !call.wasTryingToJoin) {
            this.audioAsset.stop();
          } else if(call.wasTryingToJoin && !hasConnected) {
            this.audioAsset.play({name: 'failed'});
          } else {
            this.audioAsset.play(call.discardReason === 'busy' ? {name: 'busy'} : {name: 'end'});
          }
        } else if(state === CALL_STATE.PENDING) {
          this.audioAsset.play({name: call.isOutgoing ? 'outgoing' : 'incoming', loop: true});
        } else if(state === CALL_STATE.EXCHANGING_KEYS) {
          this.audioAsset.playIfDifferent({name: 'connect'});
        } else if(state === CALL_STATE.CONNECTING) {
          if(call.duration) {
            this.audioAsset.play({name: 'connect', loop: true});
          }
        } else {
          this.audioAsset.stop();
        }
      }
    });
    return call;
  }

  async startCallInternal(userId, isVideo) {
    this.log('startCallInternal', userId, isVideo);
    const support = await backend.calls.getPeerSupport({peerId: userId});
    if(!support) {
      return;
    }
    const {callId} = backend.calls.start({peerId: userId, video: !!isVideo && support.video});
    const call = this.createCallInstance({
      id: callId,
      isOutgoing: true,
      interlocutorUserId: userId
    });
    this.registerInstance(call);
    call.overrideConnectionState(CALL_STATE.REQUESTING);
    return call;
  }

  migrateToConference(instance) {
    this.log('migrateToConference', instance.id);
    let fingerprint;
    try {
      fingerprint = instance.emojisFingerprint;
    } catch{
      fingerprint = undefined;
    }
    this.migratedCallSnapshot = {
      interlocutorUserId: instance.interlocutorUserId,
      duration: instance.duration,
      emojisFingerprint: fingerprint,
      wasMuted: instance.isMuted,
      wasVideo: instance.isSharingVideo,
      timestamp: Date.now()
    };
    instance.overrideConnectionState(CALL_STATE.CLOSED);
    try {
      instance.stopPhoneCall?.();
    } catch(err) {
      this.log.error('migrateToConference: stopPhoneCall failed', err);
    }
    this.audioAsset?.stop();
  }

  consumeMigratedCallSnapshot() {
    const snap = this.migratedCallSnapshot;
    this.migratedCallSnapshot = undefined;
    return snap;
  }
}

const callsController = new CallsController();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.callsController = callsController);
export default callsController;
