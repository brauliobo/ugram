var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import getCallAudioAsset from '@components/call/getAudioAsset';
import { MOUNT_CLASS_TO } from '@config/debug';
import IS_CALL_SUPPORTED from '@environment/callSupport';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import insertInDescendSortedArray from '@helpers/array/insertInDescendSortedArray';
import bytesCmpConstTime from '@helpers/bytes/bytesCmpConstTime';
import EventListenerBase from '@helpers/eventListenerBase';
import tsNow from '@helpers/tsNow';
import { logger } from '@lib/logger';
import apiManagerProxy from '@lib/apiManagerProxy';
import { NULL_PEER_ID } from '@appManagers/constants';
import rootScope from '@lib/rootScope';
import CallInstance from '@lib/calls/callInstance';
import CALL_STATE from '@lib/calls/callState';
import IS_CONFERENCE_CALL_SUPPORTED from '@environment/conferenceCallSupport';
const CALL_REQUEST_TIMEOUT = 45e3;
export class CallsController extends EventListenerBase {
    construct(managers) {
        this.managers = managers;
        this.log = logger('CC');
        if (!IS_CALL_SUPPORTED) {
            return;
        }
        this.audioAsset = getCallAudioAsset();
        this.tempId = 0;
        this.instances = new Map();
        this.sortedInstances = [];
        rootScope.addEventListener('call_update', (call) => __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            let instance = this.instances.get(call.id);
            if (instance) {
                instance.setPhoneCall(call);
            }
            switch (call._) {
                case 'phoneCallDiscarded': {
                    if (instance) {
                        // Server-initiated migration to a conference call: the 1-on-1
                        // is being ended specifically so both parties can rejoin via
                        // the new GroupCall. Hand off via the conference path (which
                        // suppresses the "call ended" audio + preserves duration/emoji)
                        // instead of the normal hangUp. Gated until the SFU exposes a
                        // multi-mid layout to browser clients — see
                        // docs/conf-call-browser-recv-blocker.md.
                        if (((_a = call.reason) === null || _a === void 0 ? void 0 : _a._) === 'phoneCallDiscardReasonMigrateConferenceCall' && IS_CONFERENCE_CALL_SUPPORTED) {
                            this.migrateToConference(instance);
                            break;
                        }
                        instance.hangUp(call.reason, true);
                    }
                    break;
                }
                case 'phoneCallAccepted': {
                    if (instance) {
                        /* if(!this.verifyProtocolCompatibility(call.protocol)) {
                          instance.hangUp('phoneCallDiscardReasonDisconnect');
                          rootScope.dispatchEvent('call_incompatible', instance.interlocutorUserId);
                          break;
                        } */
                        instance.confirmCall();
                    }
                    break;
                }
                case 'phoneCallRequested': {
                    if (!instance) {
                        /* if(!this.verifyProtocolCompatibility(call.protocol)) {
                          rootScope.dispatchEvent('call_incompatible', call.admin_id);
                          break;
                        } */
                        instance = this.createCallInstance({
                            isOutgoing: false,
                            interlocutorUserId: call.admin_id
                        });
                        instance.overrideConnectionState(CALL_STATE.PENDING);
                        instance.setPhoneCall(call);
                        instance.setHangUpTimeout(CALL_REQUEST_TIMEOUT, 'phoneCallDiscardReasonMissed');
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
                    if (!instance || instance.encryptionKey || ((_b = instance.dh) === null || _b === void 0 ? void 0 : _b.g_a) || instance.isVerifyingPeerG_a) {
                        break;
                    }
                    instance.isVerifyingPeerG_a = true;
                    const dh = instance.dh;
                    const g_a = call.g_a_or_b;
                    const g_a_hash = yield apiManagerProxy.invokeCrypto('sha256', g_a);
                    if (!bytesCmpConstTime(dh.g_a_hash, g_a_hash)) {
                        this.log.error('Incorrect g_a_hash', dh.g_a_hash, g_a_hash);
                        instance.hangUp('phoneCallDiscardReasonDisconnect');
                        break;
                    }
                    let key, key_fingerprint;
                    try {
                        ({ key, key_fingerprint } = yield this.managers.appCallsManager.computeKey(g_a, dh.b, dh.p));
                    }
                    catch (err) {
                        this.log.error('computeKey failed (invalid DH public value)', err, g_a, dh);
                        instance.hangUp('phoneCallDiscardReasonDisconnect');
                        break;
                    }
                    if (call.key_fingerprint !== key_fingerprint) {
                        this.log.error('Incorrect key fingerprint', call.key_fingerprint, key_fingerprint, g_a, dh);
                        instance.hangUp('phoneCallDiscardReasonDisconnect');
                        break;
                    }
                    // Authenticated against both the commitment and the key fingerprint — only
                    // now may it drive the SAS.
                    instance.dh.g_a = g_a;
                    instance.encryptionKey = key;
                    instance.joinCall();
                    break;
                }
            }
        }));
        rootScope.addEventListener('call_signaling', ({ callId, data }) => {
            const instance = this.instances.get(callId);
            if ((instance === null || instance === void 0 ? void 0 : instance.id) !== callId) {
                return;
            }
            instance.onUpdatePhoneCallSignalingData(data);
        });
        // Conference chain delivery (sub_chain_id 0 = blocks, 1 = broadcasts)
        // is handled by `GroupCallInstance.attachE2e` for the active instance.
    }
    get currentCall() {
        var _a;
        return (_a = this.sortedInstances) === null || _a === void 0 ? void 0 : _a[0];
    }
    getCallByUserId(userId) {
        for (const [callId, instance] of this.instances) {
            if (instance.interlocutorUserId === userId) {
                return instance;
            }
        }
    }
    createCallInstance(options) {
        const call = new CallInstance(Object.assign({ managers: this.managers }, options));
        call.addEventListener('state', (state) => {
            const currentCall = this.currentCall;
            if (state === CALL_STATE.CLOSED) {
                this.instances.delete(call.id);
                indexOfAndSplice(this.sortedInstances, call);
            }
            else {
                insertInDescendSortedArray(this.sortedInstances, call, 'sortIndex');
            }
            if (state === CALL_STATE.EXCHANGING_KEYS) {
                call.wasTryingToJoin = true;
            }
            const hasConnected = call.connectedAt !== undefined;
            if (state === CALL_STATE.EXCHANGING_KEYS || (state === CALL_STATE.CONNECTING && hasConnected)) {
                call.setHangUpTimeout(CALL_REQUEST_TIMEOUT, 'phoneCallDiscardReasonDisconnect');
            }
            else {
                call.clearHangUpTimeout();
            }
            if (currentCall === call || !currentCall) {
                if (state === CALL_STATE.CLOSED) {
                    if (!call.isOutgoing && !call.wasTryingToJoin) { // incoming call has been accepted on other device or ended
                        this.audioAsset.stop();
                    }
                    else if (call.wasTryingToJoin && !hasConnected) { // something has happened during the key exchanging
                        this.audioAsset.play({ name: 'failed' });
                    }
                    else {
                        this.audioAsset.play(call.discardReason._ === 'phoneCallDiscardReasonBusy' ? { name: 'busy' } : { name: 'end' });
                    }
                }
                else if (state === CALL_STATE.PENDING) {
                    this.audioAsset.play({ name: call.isOutgoing ? 'outgoing' : 'incoming', loop: true });
                }
                else if (state === CALL_STATE.EXCHANGING_KEYS) {
                    this.audioAsset.playIfDifferent({ name: 'connect' });
                }
                else if (state === CALL_STATE.CONNECTING) {
                    if (call.duration) {
                        this.audioAsset.play({ name: 'connect', loop: true });
                    }
                }
                else {
                    this.audioAsset.stop();
                }
            }
        });
        call.addEventListener('id', (id, prevId) => {
            if (prevId !== undefined) {
                this.instances.delete(prevId);
            }
            const hasCurrent = !!this.currentCall;
            this.instances.set(id, call);
            if (prevId === undefined) {
                this.dispatchEvent('instance', { instance: call, hasCurrent: hasCurrent });
            }
        });
        return call;
    }
    startCallInternal(userId, isVideo) {
        return __awaiter(this, void 0, void 0, function* () {
            this.log('p2pStartCallInternal', userId, isVideo);
            const fullInfo = yield this.managers.appProfileManager.getProfile(userId);
            if (!fullInfo)
                return;
            const { video_calls_available } = fullInfo.pFlags;
            const call = this.createCallInstance({
                isOutgoing: true,
                interlocutorUserId: userId
            });
            call.overrideConnectionState(CALL_STATE.REQUESTING);
            call.setPhoneCall({
                _: 'phoneCallWaiting',
                access_hash: '',
                admin_id: NULL_PEER_ID,
                date: tsNow(true),
                id: --this.tempId,
                participant_id: userId,
                protocol: call.protocol,
                pFlags: {
                    video: isVideo || undefined
                }
            });
            // return;
            this.managers.appCallsManager.generateDh().then((dh) => __awaiter(this, void 0, void 0, function* () {
                call.dh = dh;
                return this.managers.appCallsManager.requestCall(userId, call.protocol, call.dh.g_a_hash, isVideo && video_calls_available);
            })).then((phoneCall) => {
                call.overrideConnectionState(CALL_STATE.PENDING);
                call.setPhoneCall(phoneCall);
                call.setHangUpTimeout(CALL_REQUEST_TIMEOUT, 'phoneCallDiscardReasonHangup');
            }).catch((err) => {
                this.log.error('outgoing call DH/setup error', err);
                call.hangUp('phoneCallDiscardReasonHangup');
            });
        });
    }
    migrateToConference(instance) {
        var _a, _b, _c;
        this.log('migrateToConference', instance.id);
        let fingerprint;
        try {
            fingerprint = instance.getEmojisFingerprint();
        }
        catch (_d) {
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
        // Tear down the 1-on-1 without sending discard or playing audio. The
        // server already discarded the call; instance.hangUp with no reason
        // skips the API call but still walks the state machine to CLOSED.
        instance.overrideConnectionState(CALL_STATE.CLOSED);
        try {
            (_b = (_a = instance).stopPhoneCall) === null || _b === void 0 ? void 0 : _b.call(_a);
        }
        catch (err) {
            this.log.error('migrateToConference: stopPhoneCall failed', err);
        }
        (_c = this.audioAsset) === null || _c === void 0 ? void 0 : _c.stop();
    }
    // Consume the migration snapshot. The conference connect flow calls this
    // exactly once after spinning up the ConferenceCallInstance so it can hydrate
    // the topbar from the prior 1-on-1's timer / fingerprint.
    consumeMigratedCallSnapshot() {
        const snap = this.migratedCallSnapshot;
        this.migratedCallSnapshot = undefined;
        return snap;
    }
}
const callsController = new CallsController();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.callsController = callsController);
export default callsController;
