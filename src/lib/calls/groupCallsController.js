import {getGroupCallAudioAssetPort} from '@lib/calls/ports';
import { MOUNT_CLASS_TO } from '@config/debug';
import EventListenerBase from '@helpers/eventListenerBase';
import { logger } from '@lib/logger';
import GroupCallInstance from '@lib/calls/groupCallInstance';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import createMainStreamManager from '@lib/calls/helpers/createMainStreamManager';
import senderKind from '@lib/calls/helpers/senderKind';
import { generateSsrc } from '@lib/calls/localConferenceDescription';
import backend, {BACKEND_EVENTS} from '@backend';
import {NULL_PEER_ID} from '@backend/constants';
const IS_MUTED = true;
// How long after ICE reaches `connected` we still allow the full RTCPeerConnection
// (which only flips to `connected` once DTLS completes) to come up before we treat
// the media transport as stalled. DTLS normally finishes in well under a second;
// 10s is generous and avoids false positives on slow networks.
const CONNECTION_ESTABLISH_TIMEOUT_MS = 10000;
export function makeSsrcsFromParticipant(participant) {
    var _a, _b;
    return [
        makeSsrcFromParticipant(participant, 'audio', participant.source),
        ((_a = participant.video) === null || _a === void 0 ? void 0 : _a.audio_source) && makeSsrcFromParticipant(participant, 'audio', participant.video.audio_source),
        participant.video && makeSsrcFromParticipant(participant, 'video', participant.video.source_groups, participant.video.endpoint),
        ((_b = participant.presentation) === null || _b === void 0 ? void 0 : _b.audio_source) && makeSsrcFromParticipant(participant, 'audio', participant.presentation.audio_source),
        participant.presentation && makeSsrcFromParticipant(participant, 'video', participant.presentation.source_groups, participant.presentation.endpoint)
    ].filter(Boolean);
}
;
export function makeSsrcFromParticipant(participant, type, source, endpoint) {
    return generateSsrc(type, source, endpoint);
}
export class GroupCallsController extends EventListenerBase {
    construct(options = {}) {
        this.audioAsset = options.audioAsset || (options.getAudioAsset || getGroupCallAudioAssetPort())();
        this.createPttController = options.createPttController;
        this.log = logger('GCC');
        backend.events.on(BACKEND_EVENTS.GROUP_CALL_UPDATE, (groupCall) => {
            const { currentGroupCall } = this;
            if ((currentGroupCall === null || currentGroupCall === void 0 ? void 0 : currentGroupCall.id) === groupCall.id) {
                currentGroupCall.groupCall = groupCall;
                if (backend.model.call.isGroupCallDiscarded(groupCall)) {
                    currentGroupCall.hangUp(false, false, true);
                }
            }
        });
        backend.events.on(BACKEND_EVENTS.GROUP_CALL_PARTICIPANT, ({ groupCallId, participant }) => {
            const { currentGroupCall } = this;
            if ((currentGroupCall === null || currentGroupCall === void 0 ? void 0 : currentGroupCall.id) === groupCallId) {
                currentGroupCall.onParticipantUpdate(participant /* , this.doNotDispatchParticipantUpdate */);
            }
        });
    }
    get groupCall() {
        return this.currentGroupCall;
    }
    setCurrentGroupCall(groupCall) {
        this.currentGroupCall = groupCall;
        this.dispatchEvent('instance', groupCall);
    }
    startConnectingSound() {
        this.stopConnectingSound();
        this.audioAsset.playWithTimeout({ name: 'connect', loop: true }, 2500);
    }
    stopConnectingSound() {
        this.audioAsset.stop();
        this.audioAsset.cancelDelayedPlay();
    }
    async joinGroupCall(chatId, groupCallId, muted = IS_MUTED, rejoin, joinVideo, joinAsPeerId) {
        this.audioAsset.createAudio();
        this.log(`joinGroupCall chatId=${chatId} id=${groupCallId} muted=${muted} rejoin=${rejoin}`);
        if (!rejoin && joinAsPeerId === undefined && chatId !== NULL_PEER_ID) {
            joinAsPeerId = await backend.calls.getPreferredGroupCallJoinAs(chatId.toPeerId(true))
                .catch((error) => {
                this.log.warn('getPreferredGroupCallJoinAs failed; using self', error);
                return undefined;
            });
        }
        let streamManager;
        if (rejoin) {
            streamManager = this.currentGroupCall.connections.main.streamManager;
        }
        else {
            streamManager = await createMainStreamManager(muted, joinVideo);
        }
        return this.joinGroupCallInternal(chatId, groupCallId, streamManager, muted, rejoin, joinVideo, joinAsPeerId)
            .then(() => {
            // have to refresh participants because of the new connection
            const { currentGroupCall } = this;
            if (!currentGroupCall) {
                return;
            }
            currentGroupCall.participants.then((participants) => {
                if (this.currentGroupCall !== currentGroupCall || currentGroupCall.state === GROUP_CALL_STATE.CLOSED) {
                    return;
                }
                participants.forEach((participant) => {
                    if (!backend.model.call.isParticipantSelf(participant)) {
                        currentGroupCall.onParticipantUpdate(participant);
                    }
                });
            });
        });
    }
    async joinGroupCallInternal(chatId, groupCallId, streamManager, muted, rejoin = false, joinVideo, joinAsPeerId) {
        const log = this.log.bindPrefix('joinGroupCallInternal');
        log('start', groupCallId);
        const type = 'main';
        let { currentGroupCall } = this;
        if (currentGroupCall && rejoin) {
            // currentGroupCall.connections.main.connection = connection;
            currentGroupCall.handleUpdateGroupCallParticipants = false;
            currentGroupCall.updatingSdp = false;
            log('update currentGroupCall', groupCallId, currentGroupCall);
        }
        else {
            currentGroupCall = new GroupCallInstance({
                chatId,
                id: groupCallId,
                joinAsPeerId,
                createPttController: this.createPttController,
                onSsrcRecovery: (missing) => this.rejoinGroupCall(currentGroupCall, missing)
            });
            currentGroupCall.fixSafariAudio();
            currentGroupCall.addEventListener('state', (state) => {
                if (this.currentGroupCall === currentGroupCall && state === GROUP_CALL_STATE.CLOSED) {
                    this.setCurrentGroupCall(null);
                    this.stopConnectingSound();
                    this.audioAsset.play({ name: 'end' });
                }
            });
            currentGroupCall.groupCall = await backend.calls.getGroupCallFull(groupCallId);
            const connectionInstance = currentGroupCall.createConnectionInstance({
                streamManager,
                type,
                    options: {
                        type,
                        isMuted: muted,
                        joinVideo,
                        rejoin,
                        joinAsPeerId
                }
            });
            const connection = connectionInstance.createPeerConnection();
            connection.addEventListener('negotiationneeded', () => {
                connectionInstance.negotiate();
            });
            connection.addEventListener('track', (event) => {
                log('ontrack', event);
                currentGroupCall.onTrack(event);
            });
            // Media-transport watchdog. GroupCallInstance.connectionState (and thus the
            // call UI) reports the ICE state ONLY, so a call where ICE reaches
            // `connected` but the RTCPeerConnection never does — the DTLS handshake
            // stalls, observed on restrictive networks / some VPNs — looks "connected"
            // while NO media ever flows: black video tiles, silence, the SFU data
            // channel never opens, no error anywhere. Watch the REAL connectionState
            // (which only flips to `connected` once DTLS completes) and, if it doesn't
            // get there shortly after ICE does, surface it and end the dead call
            // instead of leaving the user staring at a silent black call.
            let connectionWatchdog;
            const clearConnectionWatchdog = () => {
                if (connectionWatchdog) {
                    clearTimeout(connectionWatchdog);
                    connectionWatchdog = undefined;
                }
            };
            const armConnectionWatchdog = () => {
                clearConnectionWatchdog();
                connectionWatchdog = window.setTimeout(() => {
                    connectionWatchdog = undefined;
                    const { connectionState } = connection;
                    if (connectionState === 'connected')
                        return;
                    if (this.currentGroupCall !== currentGroupCall)
                        return;
                    log.warn('media transport stall: ICE connected but connectionState =', connectionState, '— ending call');
                    currentGroupCall.reportMediaTransportStall({ connectionState, iceConnectionState: connection.iceConnectionState });
                    currentGroupCall.hangUp();
                }, CONNECTION_ESTABLISH_TIMEOUT_MS);
            };
            connection.addEventListener('connectionstatechange', () => {
                const { connectionState } = connection;
                if (connectionState === 'connected') {
                    clearConnectionWatchdog();
                }
                else if (connectionState === 'failed') {
                    // ICE can sit at `connected` while DTLS fails, so the ICE 'failed'
                    // branch below never fires — end the call on a failed transport here.
                    clearConnectionWatchdog();
                    currentGroupCall.hangUp();
                }
            });
            connection.addEventListener('iceconnectionstatechange', () => {
                currentGroupCall.dispatchEvent('state', currentGroupCall.state);
                const { iceConnectionState } = connection;
                if (iceConnectionState === 'disconnected' || iceConnectionState === 'checking' || iceConnectionState === 'new') {
                    this.startConnectingSound();
                }
                else {
                    this.stopConnectingSound();
                }
                switch (iceConnectionState) {
                    case 'checking': {
                        break;
                    }
                    case 'closed': {
                        clearConnectionWatchdog();
                        currentGroupCall.hangUp();
                        break;
                    }
                    case 'completed': {
                        break;
                    }
                    case 'connected': {
                        // ICE is up; give DTLS a bounded window to finish (see watchdog above).
                        armConnectionWatchdog();
                        if (!currentGroupCall.joined) {
                            currentGroupCall.joined = true;
                            this.audioAsset.play({ name: 'start' });
                            backend.calls.getGroupCallParticipants(groupCallId);
                        }
                        currentGroupCall.startSsrcRecovery();
                        break;
                    }
                    case 'disconnected': {
                        break;
                    }
                    case 'failed': {
                        clearConnectionWatchdog();
                        // TODO: replace with ICE restart
                        currentGroupCall.hangUp();
                        // connection.restartIce();
                        break;
                    }
                    case 'new': {
                        break;
                    }
                }
            });
            connectionInstance.createDescription();
            connectionInstance.createDataChannel();
            connectionInstance.appendStreamToConference();
            this.setCurrentGroupCall(currentGroupCall);
            log('set currentGroupCall', groupCallId, currentGroupCall);
            this.startConnectingSound();
            return connectionInstance.negotiate();
        }
    }

    // Replace a stale SFU membership with one clean join, preserving the call UI.
    async rejoinGroupCall(instance, missingSources) {
        if (!instance || this.currentGroupCall !== instance || instance.rejoining) {
            return;
        }
        const mainSource = instance.connections.main?.sources?.audio?.source;
        const missingMain = mainSource !== undefined && missingSources.includes(mainSource >>> 0);
        if (mainSource !== undefined && !missingMain && instance.connections.presentation) {
            try {
                this.log.warn('rejoining presentation after missing SSRCs', missingSources);
                await instance.stopScreenSharing();
                await instance.startScreenSharing();
            }
            catch (error) {
                this.log.error('presentation rejoin failed', error);
            }
            finally {
                instance.ssrcRejoinInFlight = false;
            }
            return;
        }
        instance.rejoining = true;
        const { chatId, id } = instance;
        const joinVideo = instance.isSharingVideo;
        const isConference = !!instance.e2e;
        const conferenceRef = isConference ? instance.conferenceRef : undefined;
        this.log.warn('rejoining group call after missing SSRCs', id, missingSources);
        try {
            await instance.hangUp(false);
            if (this.currentGroupCall === instance) {
                this.setCurrentGroupCall(null);
            }
            if (isConference) {
                if (!conferenceRef) {
                    throw new Error('Conference call cannot be rejoined without a ref');
                }
                await this.joinConference({
                    ref: conferenceRef,
                    chatId,
                    muted: true,
                    joinVideo
                });
            }
            else {
                await this.joinGroupCall(chatId, id, true, false, joinVideo);
            }
        }
        catch (error) {
            this.log.error('group call rejoin failed', error);
        }
    }

    // ===== Encrypted conference call entry points =====
    async startConference(opts = {}) {
        const created = await backend.calls.createGroup({ e2e: true });
        return this.joinConference({
            ref: created.ref,
            chatId: opts.chatId,
            muted: opts.muted,
            joinVideo: opts.joinVideo
        });
    }

    async joinConference(opts = {}) {
        var _a, _b, _c;
        const { ref } = opts;
        this.audioAsset.createAudio();
        const streamManager = await createMainStreamManager((_a = opts.muted) !== null && _a !== void 0 ? _a : true, opts.joinVideo);
        let joinAsPeerId;
        if (opts.chatId !== undefined && opts.chatId !== NULL_PEER_ID) {
            joinAsPeerId = await backend.calls.getPreferredGroupCallJoinAs(opts.chatId.toPeerId(true))
                .catch((error) => {
                this.log.warn('getPreferredGroupCallJoinAs conference failed; using self', error);
                return undefined;
            });
        }
        const placeholderId = backend.model.call.isInputGroupCall(ref) ?
            ref.id :
            `pending-conf-${Date.now()}`;
        let frameCrypto;
        try {
            frameCrypto = await backend.calls.openFrameCrypto({
                callId: placeholderId,
                ref,
                kind: 'group'
            });
            const instance = new GroupCallInstance({
                chatId: (_b = opts.chatId) !== null && _b !== void 0 ? _b : NULL_PEER_ID,
                id: placeholderId,
                joinAsPeerId,
                createPttController: this.createPttController,
                onSsrcRecovery: (missing) => this.rejoinGroupCall(instance, missing)
            });
            instance.conferenceRef = ref;
            instance.fixSafariAudio();
            instance.attachFrameCrypto(frameCrypto);
            instance.addEventListener('state', (state) => {
                if (this.currentGroupCall === instance && state === GROUP_CALL_STATE.CLOSED) {
                    this.setCurrentGroupCall(null);
                    this.stopConnectingSound();
                    this.audioAsset.play({ name: 'end' });
                }
            });
            if (backend.model.call.isInputGroupCall(ref)) {
                instance.groupCall = await backend.calls.getGroupCallFull(ref.id)
                    .catch((error) => {
                    this.log.warn('joinConference: getGroupCallFull failed', error);
                    return undefined;
                });
            }
            const connectionInstance = instance.createConnectionInstance({
                streamManager,
                type: 'main',
                options: {
                    type: 'main',
                    isMuted: (_c = opts.muted) !== null && _c !== void 0 ? _c : true,
                    joinVideo: opts.joinVideo,
                    rejoin: false,
                    joinAsPeerId,
                    conferenceRef: ref
                }
            });
            const connection = connectionInstance.createPeerConnection();
            connection.addEventListener('negotiationneeded', () => connectionInstance.negotiate());
            connection.addEventListener('track', (event) => instance.onTrack(event));
            connection.addEventListener('iceconnectionstatechange', () => {
                instance.dispatchEvent('state', instance.state);
                const { iceConnectionState } = connection;
                if (iceConnectionState === 'disconnected' || iceConnectionState === 'checking' || iceConnectionState === 'new') {
                    this.startConnectingSound();
                }
                else {
                    this.stopConnectingSound();
                }
                if (iceConnectionState === 'connected' && !instance.joined) {
                    instance.joined = true;
                    this.audioAsset.play({ name: 'start' });
                    void backend.calls.getGroupCallParticipants(instance.id)
                        .catch((err) => this.log.warn('getGroupCallParticipants on connect failed', err));
                }
                if (iceConnectionState === 'connected') {
                    instance.startSsrcRecovery();
                }
            });
            connectionInstance.createDescription();
            connectionInstance.createDataChannel();
            connectionInstance.appendStreamToConference((sender) => {
                instance.attachE2eSendTransform(sender, senderKind(connection, sender));
            });
            connection.addEventListener('track', (event) => {
                const kind = event.track.kind === 'video' ? 'video' : 'audio';
                instance.attachE2eRecvTransform(event.receiver, kind);
            });
            this.setCurrentGroupCall(instance);
            this.startConnectingSound();
            await connectionInstance.negotiate();
            return instance;
        }
        catch (err) {
            await frameCrypto?.dispose().catch(() => undefined);
            throw err;
        }
    }
}
const groupCallsController = new GroupCallsController();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.groupCallController = groupCallsController);
export default groupCallsController;
