import getGroupCallAudioAsset from '@components/groupCall/getAudioAsset';
import { MOUNT_CLASS_TO } from '@config/debug';
import EventListenerBase from '@helpers/eventListenerBase';
import { logger } from '@lib/logger';
import rootScope from '@lib/rootScope';
import GroupCallInstance from '@lib/calls/groupCallInstance';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import createMainStreamManager from '@lib/calls/helpers/createMainStreamManager';
import senderKind from '@lib/calls/helpers/senderKind';
import { generateSsrc } from '@lib/calls/localConferenceDescription';
import { EncryptWorkerHost } from '@lib/calls/e2e/encryptWorkerHost';
import { randomBytes } from '@lib/calls/e2e/crypto';
import { PrivateKey } from '@lib/calls/e2e/keys';
import { NULL_PEER_ID } from '@appManagers/constants';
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
export function generateSelfVideo(source, audioSource) {
    return source && {
        _: 'groupCallParticipantVideo',
        pFlags: {},
        endpoint: '',
        source_groups: source.sourceGroups,
        audio_source: audioSource
    };
}
export class GroupCallsController extends EventListenerBase {
    construct(managers) {
        this.managers = managers;
        this.audioAsset = getGroupCallAudioAsset();
        this.log = logger('GCC');
        rootScope.addEventListener('group_call_update', (groupCall) => {
            const { currentGroupCall } = this;
            if ((currentGroupCall === null || currentGroupCall === void 0 ? void 0 : currentGroupCall.id) === groupCall.id) {
                currentGroupCall.groupCall = groupCall;
                if (groupCall._ === 'groupCallDiscarded') {
                    currentGroupCall.hangUp(false, false, true);
                }
            }
        });
        rootScope.addEventListener('group_call_participant', ({ groupCallId, participant }) => {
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
        if (groupCall) {
            this.dispatchEvent('instance', groupCall);
        }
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
            const groupCallsManager = this.managers.appGroupCallsManager;
            if (groupCallsManager === null || groupCallsManager === void 0 ? void 0 : groupCallsManager.getPreferredGroupCallJoinAs) {
                joinAsPeerId = await groupCallsManager.getPreferredGroupCallJoinAs(chatId)
                    .catch((error) => {
                    this.log.warn('getPreferredGroupCallJoinAs failed; using self', error);
                    return undefined;
                });
            }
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
                    if (!participant.pFlags.self) {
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
                managers: this.managers,
                joinAsPeerId,
                onSsrcRecovery: (missing) => this.rejoinGroupCall(currentGroupCall, missing)
            });
            currentGroupCall.fixSafariAudio();
            currentGroupCall.addEventListener('state', (state) => {
                if (this.currentGroupCall === currentGroupCall && state === GROUP_CALL_STATE.CLOSED) {
                    this.setCurrentGroupCall(null);
                    this.stopConnectingSound();
                    this.audioAsset.play({ name: 'end' });
                    rootScope.dispatchEvent('chat_update', currentGroupCall.chatId);
                }
            });
            currentGroupCall.groupCall = await this.managers.appGroupCallsManager.getGroupCallFull(groupCallId);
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
                            this.managers.appGroupCallsManager.getGroupCallParticipants(groupCallId);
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
        const conferenceInput = isConference ? (instance.toInputGroupCall?.() || instance.conferenceInput) : undefined;
        const selfUserId = isConference ? instance.selfUserId : undefined;
        this.log.warn('rejoining group call after missing SSRCs', id, missingSources);
        try {
            await instance.hangUp(false);
            if (this.currentGroupCall === instance) {
                this.setCurrentGroupCall(null);
            }
            if (isConference) {
                if (!conferenceInput || !selfUserId) {
                    throw new Error('Conference call cannot be rejoined without an input and user id');
                }
                await this.joinConference({
                    input: conferenceInput,
                    selfUserId,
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

    // ===== TdE2E conference call entry points =====
    //
    // Both initiator and joinee follow tdlib's canonical flow
    // (GroupCallManager.cpp:4445 try_join_group_call → do_join_group_call):
    //   1. ALWAYS poll subchain 0 (`phone.getGroupCallChainBlocks`, offset=-1,
    //      limit=1) to find the chain head.
    //   2. If empty → build a zero block (height 0). Otherwise → build a
    //      self-add block referencing the head.
    //   3. Submit via `phone.joinGroupCall(call, public_key, block, params)`.
    //
    // For `startConference` we first call `phone.createConferenceCall(flags=0)`
    // to mint the empty call (tdesktop: calls_group_common.cpp:483
    // `MakeConferenceCall`; iOS: TelegramEngine/Calls/GroupCalls.swift:3348
    // `_internal_createConferenceCall`) and then delegate to `joinConference`.
    //
    // We deliberately do NOT use the single-call `createConferenceCall(
    // flags=join|public_key|block|params)` shortcut that tdesktop's
    // `GroupCall::startConference` uses (calls_group_call.cpp:1730) — that
    // path is for migrating from an existing 1-on-1 / scheduled call, where
    // there's no separate "empty create" step.
    async startConference(opts) {
        // Step 1: create empty conference (flags=0). Returns updates carrying the
        // new inputGroupCall.
        const emptyUpdates = await this.managers.appCallsManager.createEmptyConferenceCall();
        const input = this.findInputGroupCallFromUpdates(emptyUpdates);
        if (!input || input._ !== 'inputGroupCall') {
            throw new Error('startConference: no inputGroupCall in createConferenceCall(flags=0) response');
        }
        // Step 2: join via the canonical flow. tdlib does NOT special-case
        // "just created my own conference" — it always polls the chain first
        // and decides zero-vs-self-add based on what comes back. This matters
        // because empty-create may leave the chain in a server-specific state
        // (e.g. an implicit chain head) that we discover via the poll.
        return this.joinConference({
            input,
            selfUserId: opts.selfUserId,
            chatId: opts.chatId,
            muted: opts.muted,
            joinVideo: opts.joinVideo
        });
    }
    // Drive an incoming conference (we've been invited or have the invite link).
    // Fetches the latest block from the server, builds our self-add block,
    // then joins the SFU.
    async joinConference(opts) {
        // All three `InputGroupCall` variants are accepted by
        // `phone.getGroupCallChainBlocks` + `phone.joinGroupCall` server-side:
        //   - inputGroupCall(id, access_hash) — the canonical form we already have
        //   - inputGroupCallSlug(slug)        — invite-link join (no msg)
        //   - inputGroupCallInviteMessage(msg_id) — invite-message join
        // The latter two return the real id+access_hash inside the join response.
        // tdesktop: calls_group_call.cpp:4251 `inputCallSafe`.
        if (opts.input._ !== 'inputGroupCall' &&
            opts.input._ !== 'inputGroupCallSlug' &&
            opts.input._ !== 'inputGroupCallInviteMessage') {
            throw new Error(`joinConference: unsupported call ref kind ${opts.input._}`);
        }
        const worker = new EncryptWorkerHost();
        let seed;
        let publicKey;
        let selfParticipant;
        // Build (or rebuild) the join block by polling the chain head and either
        // making a self-add block on top of it OR a zero block if the chain is
        // empty. Used both for the initial submit AND for CONF_WRITE_CHAIN_INVALID
        // retries (where the chain may have advanced).
        const buildJoinBlock = async() => {
            const lastBlock = await this.fetchLastConferenceBlock(opts.input);
            if (!seed) {
                seed = randomBytes(32);
                const tempSk = PrivateKey.fromSeed(seed);
                publicKey = new Uint8Array(tempSk.publicKeyBytes);
                tempSk.destroy();
                // Same tdlib conventions as zero-block: version=0, perms = 3 (Add|Remove).
                selfParticipant = {
                    userId: opts.selfUserId,
                    publicKey,
                    canAddUsers: true,
                    canRemoveUsers: true,
                    version: 0
                };
            }
            return lastBlock ?
                worker.createSelfAddBlock({
                    privateSeed: seed,
                    previousBlockServer: lastBlock,
                    self: selfParticipant
                }) :
                worker.createZeroBlock({
                    privateSeed: seed,
                    groupState: { participants: [selfParticipant], externalPermissions: 3 }
                });
        };
        try {
            // Always poll the chain head first. tdlib does this for both "create"
            // and "join" — see GroupCallManager.cpp:4445 try_join_group_call.
            const joinBlock = await buildJoinBlock();
            return await this.joinConferenceCommon({
                input: opts.input,
                worker,
                seed,
                publicKey,
                selfUserId: opts.selfUserId,
                lastBlockServer: joinBlock,
                rebuildBlock: buildJoinBlock,
                chatId: opts.chatId,
                muted: opts.muted,
                joinVideo: opts.joinVideo
            });
        }
        catch (e) {
            await worker.terminate().catch(() => undefined);
            throw e;
        }
    }
    // Shared tail of both startConference and joinConference: spin up the
    // GroupCallInstance, attach the worker, drive joinGroupCallInternal with
    // the e2e extras (public_key + block).
    async joinConferenceCommon(opts) {
        var _a, _b, _c;
        this.audioAsset.createAudio();
        const streamManager = await createMainStreamManager((_a = opts.muted) !== null && _a !== void 0 ? _a : true, opts.joinVideo);
        let joinAsPeerId;
        if (opts.chatId !== undefined && opts.chatId !== NULL_PEER_ID) {
            const groupCallsManager = this.managers.appGroupCallsManager;
            if (groupCallsManager === null || groupCallsManager === void 0 ? void 0 : groupCallsManager.getPreferredGroupCallJoinAs) {
                joinAsPeerId = await groupCallsManager.getPreferredGroupCallJoinAs(opts.chatId)
                    .catch((error) => {
                    this.log.warn('getPreferredGroupCallJoinAs conference failed; using self', error);
                    return undefined;
                });
            }
        }
        // Pick a stable placeholder id for the instance until the real id arrives
        // in the join response. For id-form input we already know it; for slug or
        // create modes we use a synthetic id and let the join flow rewrite it.
        // For id-form input keep the id in its native (fetchLong) form so it stays
        // === the manager's cache key; slug/create modes get a synthetic sentinel
        // that the join response rewrites to the real id.
        const placeholderId = (opts.input && opts.input._ === 'inputGroupCall') ?
            opts.input.id :
            `pending-conf-${Date.now()}`;
        const instance = new GroupCallInstance({
            chatId: (_b = opts.chatId) !== null && _b !== void 0 ? _b : NULL_PEER_ID,
            id: placeholderId,
            managers: this.managers,
            joinAsPeerId,
            onSsrcRecovery: (missing) => this.rejoinGroupCall(instance, missing)
        });
        instance.conferenceInput = opts.input;
        instance.fixSafariAudio();
        instance.attachE2e(opts.worker, opts.selfUserId);
        // Hydrate the worker against the block we built/fetched.
        await opts.worker.init({
            userId: opts.selfUserId,
            privateSeed: opts.seed,
            lastBlockServer: opts.lastBlockServer
        });
        instance.addEventListener('state', (state) => {
            if (this.currentGroupCall === instance && state === GROUP_CALL_STATE.CLOSED) {
                this.setCurrentGroupCall(null);
                this.stopConnectingSound();
                this.audioAsset.play({ name: 'end' });
                void opts.worker.terminate().catch(() => undefined);
            }
        });
        // For id-form input we can hydrate the full call now. For slug-form input
        // the access_hash is still unknown — we hydrate after joinGroupCall echoes
        // back the real updateGroupCall with id+access_hash.
        if (opts.input && opts.input._ === 'inputGroupCall') {
            instance.groupCall = await this.managers.appGroupCallsManager
                .getGroupCallFull(opts.input.id)
                .catch(() => undefined);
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
                e2ePublicKey: opts.publicKey,
                e2eBlock: opts.lastBlockServer,
                // Pass non-id-form input straight through. The default codepath
                // (getGroupCallInput) would synthesise id+access_hash from our
                // placeholder id, which the server rejects for invitees.
                e2eCallInput: (opts.input && opts.input._ !== 'inputGroupCall') ? opts.input : undefined,
                // Wire rebuild callback so the connection layer can recover from
                // CONF_WRITE_CHAIN_INVALID without tearing down the WebRTC stack.
                e2eRebuildBlock: opts.rebuildBlock
            }
        });
        const connection = connectionInstance.createPeerConnection();
        connection.addEventListener('negotiationneeded', () => connectionInstance.negotiate());
        connection.addEventListener('track', (event) => instance.onTrack(event));
        connection.addEventListener('iceconnectionstatechange', () => {
            instance.dispatchEvent('state', instance.state);
            // Mirror the legacy joinGroupCallInternal path (line ~192): bracket the
            // looping `connect` tone around the pre-connected ICE states. Without
            // this the tone plays forever even after we're fully joined — the UI
            // reports CONNECTED but the audio asset never stops.
            const { iceConnectionState } = connection;
            if (iceConnectionState === 'disconnected' || iceConnectionState === 'checking' || iceConnectionState === 'new') {
                this.startConnectingSound();
            }
            else {
                this.stopConnectingSound();
            }
            // On first transition to connected: fetch participants. The legacy
            // joinGroupCall path does this (line ~217) — without it the SFU
            // never sends us our own participant entry, leaving
            // `instance.participant` undefined and the UI in a half-broken
            // "no self info" state. Also play the join-success chime so the
            // user has audible feedback that media is live.
            if (iceConnectionState === 'connected' && !instance.joined) {
                instance.joined = true;
                this.audioAsset.play({ name: 'start' });
                void this.managers.appGroupCallsManager.getGroupCallParticipants(instance.id)
                    .catch((err) => this.log.warn('getGroupCallParticipants on connect failed', err));
            }
            if (iceConnectionState === 'connected') {
                instance.startSsrcRecovery();
            }
        });
        connectionInstance.createDescription();
        connectionInstance.createDataChannel();
        // Senders: attach transform between createTransceiver and replaceTrack
        // — the only window Chrome's script-transform machinery accepts. The
        // streamManager hook fires synchronously in that gap; LocalConferenceDescription
        // iterates audio first so the kind sequence matches `types`.
        connectionInstance.appendStreamToConference((sender) => {
            // sender.track isn't bound yet; infer kind from the transceiver's
            // receiver track (see senderKind). Main connection → default channel 0.
            instance.attachE2eSendTransform(sender, senderKind(connection, sender));
        });
        // Receive-side e2e transforms are attached PER REMOTE SSRC in
        // GroupCallInstance.onParticipantUpdate, right after each recvonly
        // transceiver is created and BEFORE its decoder binds — the only window
        // Chrome accepts a recv transform. The SFU exposes no m-lines, only SSRCs
        // (one per remote stream); we mint one recvonly m-line per SSRC exactly
        // like a legacy voice chat. The previous model — pre-adding a single
        // multiplexed recvonly audio + video m-line here and hoping every
        // participant funnelled through it — was wrong: the SFU never reused
        // those mids, and a lone receiver fed many SSRCs is what made Chrome pump
        // ~5 frames then bypass the transform.
        //
        // This `track` listener is a defensive fallback only: attachE2eRecvTransform
        // is idempotent (no-ops when the receiver already carries a transform), so
        // it fires meaningfully only for a receiver that somehow wasn't attached at
        // creation time.
        connection.addEventListener('track', (event) => {
            const kind = event.track.kind === 'video' ? 'video' : 'audio';
            instance.attachE2eRecvTransform(event.receiver, kind);
        });
        this.setCurrentGroupCall(instance);
        this.startConnectingSound();
        await connectionInstance.negotiate();
        return instance;
    }
    // Fetch the tip of subchain 0. Returns `undefined` if the chain is empty
    // (server returned zero blocks) — caller should build a zero block in that
    // case. Mirrors tdlib's `GetGroupCallLastBlockQuery` → `do_join_group_call`
    // (GroupCallManager.cpp:4513): empty → zero block, otherwise → self-add.
    // Accepts either `inputGroupCall` or `inputGroupCallSlug`.
    async fetchLastConferenceBlock(input) {
        // sub_chain_id 0 is the block chain. offset=-1, limit=1 fetches the tip
        // (see schema: phone.getGroupCallChainBlocks → Updates).
        const updates = await this.managers.appCallsManager.getGroupCallChainBlocks(input, 0, -1, 1);
        // Surface the embedded updates through the normal pipeline so any side
        // effects (e.g. updateGroupCall) are applied to local state.
        this.managers.apiUpdatesManager.processUpdateMessage(updates);
        const blocks = this.extractBlocksFromUpdates(updates);
        if (blocks.length === 0)
            return undefined;
        return blocks[blocks.length - 1];
    }
    // Extract chain blocks from an Updates wrapper. Per schema, phone.getGroupCallChainBlocks
    // returns Updates whose body contains an updateGroupCallChainBlocks with
    // `.blocks: Uint8Array[]`.
    extractBlocksFromUpdates(updates) {
        if (updates._ !== 'updates' && updates._ !== 'updatesCombined')
            return [];
        for (const u of updates.updates) {
            if (u._ === 'updateGroupCallChainBlocks')
                return u.blocks;
        }
        return [];
    }
    findInputGroupCallFromUpdates(updates) {
        if (updates._ !== 'updates' && updates._ !== 'updatesCombined')
            return undefined;
        for (const u of updates.updates) {
            if (u._ === 'updateGroupCall' && u.call._ !== 'groupCallDiscarded') {
                return { _: 'inputGroupCall', id: u.call.id, access_hash: u.call.access_hash };
            }
        }
        return undefined;
    }
}
const groupCallsController = new GroupCallsController();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.groupCallController = groupCallsController);
export default groupCallsController;
