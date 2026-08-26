import { IS_SAFARI } from '@environment/userAgent';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import safeAssign from '@helpers/object/safeAssign';
import throttle from '@helpers/schedulers/throttle';
import { logger } from '@lib/logger';
import { NULL_PEER_ID } from '@appManagers/constants';
import rootScope from '@lib/rootScope';
import CallInstanceBase from '@lib/calls/callInstanceBase';
import GroupCallConnectionInstance from '@lib/calls/groupCallConnectionInstance';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import getScreenConstraints from '@lib/calls/helpers/getScreenConstraints';
import getScreenStream from '@lib/calls/helpers/getScreenStream';
import getStream from '@lib/calls/helpers/getStream';
import getVideoConstraints from '@lib/calls/helpers/getVideoConstraints';
import stopTrack from '@lib/calls/helpers/stopTrack';
import StreamManager from '@lib/calls/streamManager';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import { generateSelfVideo, makeSsrcFromParticipant, makeSsrcsFromParticipant } from '@lib/calls/groupCallsController';
import { deserializeGroupCallMessage, serializeGroupCallMessage } from '@lib/calls/e2e/groupCallMessage';
import { randomLong } from '@helpers/random';
// If a conference poller hasn't reached the server in this long while the call
// is alive, the watchdog forces recovery. Comfortably past the poll cadences
// (chain 1.5s, participants 5s) so transient network hiccups don't trip it.
const E2E_SYNC_STALL_MS = 15000;
// How often the watchdog checks for the stall above.
const E2E_WATCHDOG_INTERVAL_MS = 5000;
export default class GroupCallInstance extends CallInstanceBase {
    constructor(options) {
        super();
        // ssrc → e2e user_id mapping. Populated from SFU signaling so the recv
        // RTCRtpScriptTransform knows who sent each frame for Ed25519 verify.
        this.e2eUserBySsrc = new Map();
        this.e2eChainOffsets = { 0: 0, 1: 0 };
        // Conference participant reconciliation (see refreshConferenceParticipants).
        // `prevConferenceMembers` is the last e2e group_state member set we synced;
        // the periodic timer is a backstop for changes the blockchain doesn't surface
        // promptly (e.g. an ungraceful disconnect that the SFU drops before a removal
        // block lands). `refreshingConferenceParticipants` de-dupes overlapping runs.
        this.prevConferenceMembers = '';
        this.refreshingConferenceParticipants = false;
        // ===== Conference-sync watchdog =====
        //
        // Both conference pollers (pollE2eChain, refreshConferenceParticipants) bail
        // SILENTLY when our cached `groupCall` is missing/discarded — getGroupCallInput
        // throws without it. If that state persists, media keeps flowing but the call
        // stops learning about unmutes/joins: a participant who unmutes is seen (SFU
        // speaking signal is plaintext) but not heard — their audio SSRC never enters
        // the e2e recv map, so frames pass through still-encrypted (silence). Observed
        // live: a ~19-minute stall that only cleared on a manual re-join. These track
        // when each poller last actually REACHED the server; the watchdog re-hydrates
        // `groupCall` and re-kicks the pollers when either goes stale.
        this.lastChainPollAt = 0;
        this.lastParticipantsRefreshAt = 0;
        this.lastPollBailReason = '';
        this.recoveringConferenceSync = false;
        // Cooldown (per reason) for the user-facing bug breadcrumb — see reportConferenceBug.
        this.reportedBugAt = new Map();
        safeAssign(this, options);
        if (!this.log) {
            this.log = logger('GROUP-CALL');
        }
        if (!this.connections) {
            this.connections = {};
        }
        if (!this.isSpeakingMap) {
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
            if (state === GROUP_CALL_STATE.CLOSED) {
                this.cleanup();
            }
        });
    }
    cleanup() {
        this.stopE2eChainPolling();
        this.stopSsrcRecovery();
        if (this.onEncryptedGroupCallMessage) {
            rootScope.removeEventListener('group_call_encrypted_message', this.onEncryptedGroupCallMessage);
            this.onEncryptedGroupCallMessage = undefined;
        }
        // Terminate the e2e worker so its Web Worker thread exits. Best-effort —
        // the controller may have already done so via its own state listener,
        // but a double-terminate is harmless (encryptWorkerHost guards).
        if (this.e2e) {
            void this.e2e.terminate().catch(() => undefined);
            this.e2e = undefined;
        }
        super.cleanup();
    }
    // ===== E2E (conference) hookup =====
    //
    // Called by GroupCallsController.startConference / joinConference after
    // the worker has been initialised. The instance subscribes to worker
    // status events + relays inbound chain blocks from rootScope, and
    // automatically flushes outbound emoji broadcasts via the conference
    // MTProto channel.
    attachE2e(worker, selfUserId) {
        this.e2e = worker;
        this.selfUserId = selfUserId;
        this.onEncryptedGroupCallMessage = (event) => {
            if (String(event.groupCallId) !== String(this.id) || !this.e2e) return;
            void this.receiveEncryptedGroupCallMessage(event.fromId, event.encryptedMessage);
        };
        rootScope.addEventListener('group_call_encrypted_message', this.onEncryptedGroupCallMessage);
        worker.addEventListener('status', (ev) => {
            var _a, _b;
            this.e2eStatus = ev.status;
            this.dispatchEvent('e2eStatus', ev.status);
            // Conference membership lives on the e2e blockchain — the SFU doesn't push
            // `updateGroupCallParticipants` for conferences the way it does for legacy
            // voice chats. Every applied chain block re-emits this status, so when the
            // group_state member set changes (someone joined/left), re-sync the SFU
            // participant roster + count off it. Cheap string-key diff avoids
            // re-polling on unrelated status churn (e.g. emoji verification phases).
            const members = (((_b = (_a = ev.status) === null || _a === void 0 ? void 0 : _a.groupState) === null || _b === void 0 ? void 0 : _b.participants) || [])
                .map((p) => p.userId.toString())
                .sort()
                .join(',');
            if (members !== this.prevConferenceMembers) {
                this.prevConferenceMembers = members;
                void this.refreshConferenceParticipants();
            }
        });
        worker.addEventListener('pendingOutbound', () => {
            void this.flushE2eOutbound();
        });
        worker.addEventListener('callFailed', (ev) => {
            this.log.error('e2e: callFailed — hanging up; reason:', ev === null || ev === void 0 ? void 0 : ev.message);
            this.hangUp(true);
        });
        // Recv-transform breadcrumb (deduped worker-side). A sustained `unmapped`
        // is the "seen but not heard" failure: an inbound SSRC the e2e map never
        // learned, so its frames stay encrypted → silence. `mappedUser` shows what
        // WE pushed for that SSRC — '(none)' means the participant update that
        // should have registered it never ran (the conference-sync stall above).
        worker.addEventListener('recvDiag', (ev) => {
            const mappedUser = this.e2eUserBySsrc.get(ev.ssrc >>> 0);
            this.log.warn('e2e recv diagnostic:', ev.reason, ev.sustained ? '(SUSTAINED)' : '', 'ssrc', ev.ssrc >>> 0, 'mappedUser', mappedUser !== undefined ? mappedUser.toString() : '(none)', ev.message || '');
            // Sustained ⇒ a real stuck stream (not a transient at-join blip): the
            // "seen but not heard" symptom. Surface it to the user.
            if (ev.sustained) {
                this.reportConferenceBug(ev.reason === 'unmapped' ?
                    'inbound media undecryptable — unmapped SSRC (participant seen but not heard)' :
                    'inbound media failed to decrypt (stale key?)', {
                    ssrc: ev.ssrc >>> 0,
                    mappedUser: mappedUser !== undefined ? mappedUser.toString() : null,
                    message: ev.message
                });
            }
        });
        // Inbound chain delivery — sub_chain_id 0 is the block chain, 1 is the
        // verification broadcast channel. The server pushes these updates when it
        // can, but we also poll because conference push delivery is best-effort
        // (tdlib: TdE2E::Call::joined → shortPoll(0); shortPoll(1)).
        rootScope.addEventListener('group_call_chain_blocks', ({ callId, subChainId, blocks, nextOffset }) => {
            if (callId !== this.id || !this.e2e)
                return;
            void this.deliverE2eChainBlocks(subChainId, blocks);
            // Advance the poll cursor past what this push delivered. The cursor
            // otherwise only moves on poll responses (pollE2eChain), so a burst of
            // pushes leaves it stale and the next poll re-fetches — and re-delivers —
            // blocks the push already applied. deliverE2eChainBlocks is idempotent
            // now, so this just shrinks the redundant-fetch window; Math.max guards
            // against out-of-order pushes (the broadcast subchain delivers unordered).
            if (typeof nextOffset === 'number' && (subChainId === 0 || subChainId === 1)) {
                this.e2eChainOffsets[subChainId] = Math.max(this.e2eChainOffsets[subChainId], nextOffset);
            }
        });
        this.startE2eChainPolling();
    }
    async sendGroupCallMessage(message, entities) {
        if (!this.e2e) {
            return this.managers.appGroupCallsManager.sendGroupCallMessage(this.id, {message, entities});
        }
        const randomId = randomLong();
        const prepared = typeof message === 'string' ? {text: message, entities} : message;
        const payload = serializeGroupCallMessage(randomId, prepared);
        const encryptedMessage = await this.e2e.encryptGroupCallMessage(payload);
        const result = await this.managers.appGroupCallsManager.sendGroupCallEncryptedMessage(this.id, encryptedMessage);
        const decoded = deserializeGroupCallMessage(payload);
        if (decoded) {
            this.saveEncryptedGroupCallMessage(randomId, decoded.message, true);
        }
        return result;
    }
    saveEncryptedGroupCallMessage(randomId, message, self = false, fromId) {
        const key = String(randomId);
        if (this.encryptedMessageIds.has(key)) return;
        const id = this.nextEncryptedMessageId--;
        this.encryptedMessageIds.set(key, id);
        let from = fromId;
        if (self) {
            const selfPeerId = this.selfUserId && typeof this.selfUserId.toPeerId === 'function' ?
                this.selfUserId.toPeerId(false) : undefined;
            from = selfPeerId && this.managers.appPeersManager.getOutputPeer ?
                this.managers.appPeersManager.getOutputPeer(selfPeerId) : {
                    _: 'peerUser',
                    user_id: this.selfUserId
                };
        }
        this.managers.appGroupCallsManager.saveGroupCallMessage({_: 'inputGroupCall', id: this.id}, {
            _: 'groupCallMessage',
            id,
            from_id: from,
            message,
            date: Math.floor(Date.now() / 1000),
            pFlags: {}
        });
    }
    async receiveEncryptedGroupCallMessage(fromId, encryptedMessage) {
        try {
            const fromPeerId = getPeerId(fromId);
            const payload = await this.e2e.decryptGroupCallMessage(fromPeerId.toUserId(), encryptedMessage);
            const decoded = deserializeGroupCallMessage(payload);
            if (!decoded) return;
            const from = this.managers.appPeersManager.getOutputPeer ?
                this.managers.appPeersManager.getOutputPeer(fromPeerId) : fromId;
            this.saveEncryptedGroupCallMessage(decoded.randomId, decoded.message, false, from);
        }
        catch(error) {
            this.log.warn('decrypt group-call message failed', error);
        }
    }
    startE2eChainPolling() {
        if (this.e2eChainPollInterval)
            return;
        // Seed the watchdog clocks so it grants a full stall window before the
        // first successful poll lands (invitee/slug joins hydrate `groupCall`
        // lazily — see pollE2eChain).
        this.lastChainPollAt = this.lastParticipantsRefreshAt = Date.now();
        const tick = () => { void this.pollE2eChain(); };
        // Immediate kick — tdlib does this in `joined()`.
        tick();
        // Steady-state interval: 1500ms is a balance between latency for emoji
        // verification (commit/reveal needs both peers' broadcasts) and load.
        this.e2eChainPollInterval = setInterval(tick, 1500);
        // Backstop SFU participant poll. The blockchain-change trigger (in the
        // worker `status` handler) covers the common join/leave case; this catches
        // anything that changes the SFU roster without a chain delta. 5s matches
        // the official Android conference poll cadence.
        if (!this.conferenceParticipantsInterval) {
            this.conferenceParticipantsInterval = setInterval(() => {
                void this.refreshConferenceParticipants();
            }, 5000);
        }
        // Watchdog: detect + self-heal a silent poller stall (see field comment).
        if (!this.e2eWatchdogInterval) {
            this.e2eWatchdogInterval = setInterval(() => {
                this.e2eWatchdogTick();
            }, E2E_WATCHDOG_INTERVAL_MS);
        }
    }
    stopE2eChainPolling() {
        if (this.e2eChainPollInterval) {
            clearInterval(this.e2eChainPollInterval);
            this.e2eChainPollInterval = undefined;
        }
        if (this.conferenceParticipantsInterval) {
            clearInterval(this.conferenceParticipantsInterval);
            this.conferenceParticipantsInterval = undefined;
        }
        if (this.e2eWatchdogInterval) {
            clearInterval(this.e2eWatchdogInterval);
            this.e2eWatchdogInterval = undefined;
        }
    }

    // Keep the SFU membership alive; Telegram returns signed Int32 SSRCs.
    startSsrcRecovery() {
        if (this.ssrcRecoveryInterval || this.isClosing) {
            return;
        }
        const check = () => {
            void this.checkSsrcRecovery();
        };
        check();
        this.ssrcRecoveryInterval = setInterval(check, 5000);
    }

    stopSsrcRecovery() {
        if (this.ssrcRecoveryInterval) {
            clearInterval(this.ssrcRecoveryInterval);
            this.ssrcRecoveryInterval = undefined;
        }
    }

    getActiveSsrcs() {
        const sources = [];
        for (const type of ['main', 'presentation']) {
            const source = this.connections[type] && this.connections[type].sources.audio && this.connections[type].sources.audio.source;
            if (source !== undefined && source !== null) {
                sources.push(source >>> 0);
            }
        }
        return [...new Set(sources)];
    }

    async checkSsrcRecovery() {
        if (this.isClosing || this.connectionState !== 'connected' || this.ssrcRecoveryInFlight) {
            return;
        }
        const sources = this.getActiveSsrcs();
        if (!sources.length) {
            return;
        }
        this.ssrcRecoveryInFlight = true;
        try {
            const seen = await this.managers.appGroupCallsManager.checkGroupCall(this.id, sources);
            if (this.isClosing) {
                return;
            }
            const seenSources = new Set((seen || []).map((source) => source >>> 0));
            const missing = sources.filter((source) => !seenSources.has(source));
            if (!missing.length || this.ssrcRejoinInFlight) {
                return;
            }
            this.ssrcRejoinInFlight = true;
            this.log.warn('checkGroupCall: missing active sources', missing);
            if (this.onSsrcRecovery) {
                await this.onSsrcRecovery(missing);
                if (!this.isClosing) {
                    this.ssrcRejoinInFlight = false;
                }
            }
            else {
                this.ssrcRejoinInFlight = false;
            }
        }
        catch (error) {
            this.log.warn('checkGroupCall recovery failed', error);
            if (!this.isClosing) {
                this.ssrcRejoinInFlight = false;
            }
        }
        finally {
            this.ssrcRecoveryInFlight = false;
            if (this.isClosing) {
                this.stopSsrcRecovery();
            }
        }
    }
    // Reconcile the SFU participant roster + count for a conference. No-op for
    // legacy voice chats (gated on `this.e2e`) and while closed. The heavy
    // lifting (fresh fetch, leave reconciliation, count) lives in the manager;
    // here we just guard against overlapping runs and a torn-down call.
    async refreshConferenceParticipants() {
        if (!this.e2e || this.refreshingConferenceParticipants)
            return;
        if (this.connectionState === 'closed')
            return;
        this.refreshingConferenceParticipants = true;
        try {
            // `false` => the manager bailed (no cached groupCall), so the roster sync
            // isn't actually running. Only stamp the watchdog clock on a real fetch.
            const fetched = await this.managers.appGroupCallsManager.refreshConferenceParticipants(this.id);
            if (fetched) {
                this.lastParticipantsRefreshAt = Date.now();
            }
        }
        catch (err) {
            this.log.warn('refreshConferenceParticipants', err);
        }
        finally {
            this.refreshingConferenceParticipants = false;
        }
    }
    async pollE2eChain() {
        if (!this.e2e)
            return;
        // Lazy-hydrate `groupCall` for invitee paths (slug / inviteMessage join):
        // the join response carries `updateGroupCall` with the real id+access_hash
        // and the manager caches it, but the instance's own `groupCall` reference
        // wasn't set during joinConferenceCommon (we didn't have the id yet).
        // Pull from the cache here once it lands.
        if (!this.groupCall) {
            const cached = await this.managers.appGroupCallsManager
                .getGroupCall(this.id)
                .catch(() => undefined);
            if (cached && cached._ === 'groupCall') {
                this.groupCall = cached;
                // For invitee/slug joins the real groupCall (with participants_count,
                // title, …) only lands here, AFTER the topbar/popup first rendered off
                // an undefined ref (showing the "1" fallback count). The hydration
                // itself fires no event, so nudge a re-render — otherwise the count
                // stays frozen at 1 until the next unrelated state/participant change.
                this.dispatchEvent('state', this.state);
            }
        }
        const input = this.toInputGroupCall();
        if (!input) {
            // The silent stall the watchdog exists for. Trace it on transition.
            this.notePollBail(this.groupCall ? 'groupCall discarded' : 'groupCall missing');
            return;
        }
        this.notePollBail('');
        // We've reached the polling stage — stamp the watchdog clock at issue time
        // (not completion) so a slow response doesn't look like a stall.
        this.lastChainPollAt = Date.now();
        // Poll both subchains in parallel. Each returns the slice from
        // `offset` onward; we advance `offset` by the number of blocks returned.
        await Promise.all([0, 1].map(async(sub) => {
            var _a;
            const subChainId = sub;
            try {
                const updates = await this.managers.appCallsManager.getGroupCallChainBlocks(input, subChainId, this.e2eChainOffsets[subChainId], 
                // limit must be > 0 — server doesn't auto-pick a default. Pull a
                // generous window so we catch any backlog from a brief disconnect
                // but small enough to stay cheap.
                16);
                if (updates._ !== 'updates' && updates._ !== 'updatesCombined')
                    return;
                for (const u of updates.updates) {
                    if (u._ !== 'updateGroupCallChainBlocks')
                        continue;
                    if (u.sub_chain_id !== subChainId)
                        continue;
                    if ((_a = u.blocks) === null || _a === void 0 ? void 0 : _a.length) {
                        await this.deliverE2eChainBlocks(subChainId, u.blocks);
                    }
                    if (typeof u.next_offset === 'number') {
                        this.e2eChainOffsets[subChainId] = u.next_offset;
                    }
                }
            }
            catch (err) {
                // Transient errors are expected (network blips, brief auth churn).
                // Log and let the next tick retry.
                this.log.warn('pollE2eChain: subchain', subChainId, err);
            }
        }));
    }
    // Transition-logged bail tracing for pollE2eChain — logs once when the chain
    // poll starts (or stops) being unable to reach the server, not every tick.
    notePollBail(reason) {
        if (reason === this.lastPollBailReason)
            return;
        const wasBailing = !!this.lastPollBailReason;
        this.lastPollBailReason = reason;
        if (reason)
            this.log.warn('pollE2eChain: not polling —', reason);
        else if (wasBailing)
            this.log('pollE2eChain: reached server, resuming');
    }
    // Runs on E2E_WATCHDOG_INTERVAL_MS. If either conference poller hasn't reached
    // the server within E2E_SYNC_STALL_MS while the call is alive, force recovery.
    e2eWatchdogTick() {
        if (!this.e2e || this.connectionState === 'closed' || this.recoveringConferenceSync)
            return;
        const now = Date.now();
        const chainStall = now - this.lastChainPollAt;
        const participantsStall = now - this.lastParticipantsRefreshAt;
        if (chainStall < E2E_SYNC_STALL_MS && participantsStall < E2E_SYNC_STALL_MS)
            return;
        this.log.warn('conference sync stalled — chainPoll', Math.round(chainStall / 1000) + 's ago,', 'participants', Math.round(participantsStall / 1000) + 's ago;', 'lastBail:', this.lastPollBailReason || '(none)', '— forcing recovery');
        this.reportConferenceBug('conference sync stalled (pollers not reaching the server)', {
            chainStallSec: Math.round(chainStall / 1000),
            participantsStallSec: Math.round(participantsStall / 1000),
            lastBail: this.lastPollBailReason || '(none)'
        });
        void this.recoverConferenceSync();
    }
    // User-facing breadcrumb for the "I can't hear someone / had to re-join" class
    // of conference bug. Goes STRAIGHT to console (survives prod minify; not behind
    // the DEBUG-gated logger) plus a `window.__conferenceBug(s)` marker the user can
    // inspect any time — so they know to run downloadLogs() and send the file.
    // Also logged to the ring buffer (this.log.error) so it lands in that export.
    // Deduped per reason with a 1-minute cooldown so a persistent stall can't spam.
    reportConferenceBug(reason, details) {
        var _a;
        const now = Date.now();
        if (now - (this.reportedBugAt.get(reason) || 0) < 60000)
            return;
        this.reportedBugAt.set(reason, now);
        const payload = Object.assign({ reason, at: new Date(now).toISOString(), callId: String(this.id) }, details);
        this.log.error('CONFERENCE BUG —', reason, payload);
        try {
            console.warn('%c⚠ TELEGRAM CONFERENCE BUG', 'background:#c0392b;color:#fff;font-weight:bold;padding:2px 6px;border-radius:3px', `\n${reason}\n→ run downloadLogs() and send the file`, payload);
            const g = self;
            ((_a = g.__conferenceBugs) !== null && _a !== void 0 ? _a : (g.__conferenceBugs = [])).push(payload);
            g.__conferenceBug = payload;
        }
        catch (_b) { }
    }
    // Public surface for the controller's media-transport watchdog
    // (groupCallsController): ICE reached `connected` but the RTCPeerConnection
    // never did, i.e. the DTLS handshake didn't complete, so no audio/video ever
    // flows. Reuses the same user-visible breadcrumb + ring-buffer log path.
    reportMediaTransportStall(details) {
        this.reportConferenceBug('media transport stalled — ICE connected but DTLS did not complete (no audio/video)', details);
    }
    // Re-hydrate `groupCall` (the dependency both pollers silently bail on) and
    // re-kick them. Re-seeds the manager cache from our own copy first, because
    // once the manager loses the call `getGroupCallInput` throws and getGroupCallFull
    // can't bootstrap. Guarded against overlapping runs.
    async recoverConferenceSync() {
        if (this.recoveringConferenceSync)
            return;
        this.recoveringConferenceSync = true;
        try {
            if (this.groupCall && this.groupCall._ === 'groupCall') {
                await this.managers.appGroupCallsManager.saveGroupCall(this.groupCall)
                    .catch((err) => this.log.warn('recoverConferenceSync: saveGroupCall', err));
            }
            const fresh = await this.managers.appGroupCallsManager.getGroupCallFull(this.id, true)
                .catch((err) => {
                this.log.warn('recoverConferenceSync: getGroupCallFull failed', err);
                return undefined;
            });
            if (fresh && fresh._ === 'groupCall') {
                this.groupCall = fresh;
            }
            // Re-kick both pollers now that the cache should be warm. They stamp the
            // watchdog clocks themselves on success, quieting the next tick.
            await Promise.all([this.pollE2eChain(), this.refreshConferenceParticipants()]);
        }
        finally {
            this.recoveringConferenceSync = false;
        }
    }
    async flushE2eOutbound() {
        if (!this.e2e)
            return;
        const input = this.toInputGroupCall();
        if (!input)
            return;
        let messages;
        try {
            messages = await this.e2e.pullOutbound();
        }
        catch (err) {
            this.log.error('flushE2eOutbound: pullOutbound failed', err);
            return;
        }
        for (const bytes of messages) {
            try {
                await this.managers.appCallsManager.sendConferenceCallBroadcast(input, bytes);
            }
            catch (err) {
                this.log.error('flushE2eOutbound: sendConferenceCallBroadcast failed', err);
            }
        }
    }
    async deliverE2eChainBlocks(subChainId, blocks) {
        if (!this.e2e)
            return;
        if (subChainId === 0) {
            for (const block of blocks) {
                try {
                    await this.e2e.applyBlock({ serverBlock: block });
                }
                catch (err) {
                    this.log.error('deliverE2eChainBlocks: applyBlock failed', err);
                }
            }
        }
        else if (subChainId === 1) {
            for (const b of blocks) {
                try {
                    await this.e2e.receiveInbound({ serverMessage: b });
                }
                catch (err) {
                    this.log.error('deliverE2eChainBlocks: receiveInbound failed', err);
                }
            }
        }
        else {
            this.log.warn('deliverE2eChainBlocks: unknown sub_chain_id', subChainId);
        }
    }
    // Attach a recv transform to ONE receiver. Used by the pre-emptive
    // `addTransceiver` path in groupCallsController — receivers must have
    // their transform attached BEFORE the codec produces a frame, or Chrome
    // silently bypasses them (the parallel createEncodedStreams API throws
    // "Too late to create encoded streams" for the same condition).
    attachE2eRecvTransform(receiver, kind, channelId = 0) {
        if (!this.e2e || receiver.transform)
            return;
        try {
            receiver.transform = this.e2e.newRtcScriptTransform({ direction: 'recv', channelId, kind });
        }
        catch (err) {
            this.log.error('attachE2eRecvTransform', err);
        }
    }
    // Attach a send transform to ONE sender. Called from the streamManager's
    // `onSenderCreated` hook so we slot the transform between addTransceiver
    // and replaceTrack — the only window where Chrome will accept it without
    // silently dropping frames.
    attachE2eSendTransform(sender, kind, channelId = 0) {
        if (!this.e2e || sender.transform)
            return;
        try {
            sender.transform = this.e2e.newRtcScriptTransform({ direction: 'send', channelId, kind });
        }
        catch (err) {
            this.log.error('attachE2eSendTransform', err);
        }
    }
    // ssrc ↔ user_id mapping is populated externally as the SFU signals
    // participants. Push the full table to the worker so its recv transform
    // can dispatch each frame by `frame.getMetadata().synchronizationSource`.
    registerE2eUserSsrc(userId, ssrc) {
        const normalized = ssrc >>> 0;
        if (this.e2eUserBySsrc.get(normalized) === userId)
            return;
        this.e2eUserBySsrc.set(normalized, userId);
        this.syncSsrcMapToWorker();
    }
    // Replace the SSRC table on the worker side. Cheap enough on every
    // change — the table is small (one entry per active participant).
    syncSsrcMapToWorker() {
        if (!this.e2e)
            return;
        const entries = [];
        for (const [ssrc, userId] of this.e2eUserBySsrc)
            entries.push([ssrc, userId]);
        void this.e2e.setSsrcUsers(entries).catch((err) => {
            this.log.warn('syncSsrcMapToWorker failed', err);
        });
    }
    // Convenience: build an InputGroupCall from our cached groupCall payload.
    // Returns undefined for discarded calls (no access_hash).
    toInputGroupCall() {
        const c = this.groupCall;
        if (!c || c._ === 'groupCallDiscarded')
            return undefined;
        return { _: 'inputGroupCall', id: c.id, access_hash: c.access_hash };
    }
    get connectionState() {
        return this.connections.main.connection.iceConnectionState;
    }
    get state() {
        const { connectionState } = this;
        if (connectionState === 'closed') {
            return GROUP_CALL_STATE.CLOSED;
        }
        else if (connectionState !== 'connected' && (!IS_SAFARI || connectionState !== 'completed')) {
            return GROUP_CALL_STATE.CONNECTING;
        }
        else {
            const { participant } = this;
            // Conference invitee paths may reach `connected` before the server
            // sends our self-participant update (the SFU lists us in the next
            // `phone.getGroupCallParticipants` reply, which lands after the SDP
            // exchange completes). Treat "connected but no self yet" as MUTED —
            // we asked to join muted, and waiting for the participant payload
            // is purely informational.
            if (!participant) {
                return GROUP_CALL_STATE.MUTED;
            }
            if (!participant.pFlags.can_self_unmute) {
                return GROUP_CALL_STATE.MUTED_BY_ADMIN;
            }
            else if (participant.pFlags.muted) {
                return GROUP_CALL_STATE.MUTED;
            }
            else {
                return GROUP_CALL_STATE.UNMUTED;
            }
        }
    }
    get participants() {
        return this.managers.appGroupCallsManager.getCachedParticipants(this.id);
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
    get isClosing() {
        const { state } = this;
        return state === GROUP_CALL_STATE.CLOSED;
    }
    get streamManager() {
        return this.connections.main.streamManager;
    }
    get description() {
        return this.connections.main.description;
    }
    pinSource(source) {
        indexOfAndSplice(this.pinnedSources, source);
        this.pinnedSources.push(source);
        this.dispatchPinnedThrottled();
    }
    unpinSource(source) {
        this.hadAutoPinnedSources.delete(source);
        indexOfAndSplice(this.pinnedSources, source);
        this.dispatchPinnedThrottled();
    }
    unpinAll() {
        this.pinnedSources.length = 0;
        this.dispatchPinnedThrottled();
    }
    async getParticipantByPeerId(peerId) {
        return NULL_PEER_ID === peerId ? this.participant : (await this.participants).get(peerId);
    }
    toggleMuted() {
        return this.requestAudioSource(true).then(() => this.changeUserMuted(NULL_PEER_ID));
    }
    async changeUserMuted(peerId, muted) {
        const participant = await this.getParticipantByPeerId(peerId);
        if (NULL_PEER_ID === peerId && participant.pFlags.can_self_unmute) {
            muted = muted === undefined ? !participant.pFlags.muted : muted;
        }
        return this.editParticipant(participant, { muted });
    }
    getElement(endpoint) {
        return super.getElement(endpoint);
    }
    getVideoElementFromParticipantByType(participant, type) {
        let source;
        if (participant.pFlags.self) {
            const connectionType = type === 'video' ? 'main' : 'presentation';
            source = connectionType;
        }
        else {
            const codec = participant[type];
            source = codec.source_groups[0].sources[0];
        }
        const element = this.getElement(source);
        if (!element)
            return;
        const clone = element.cloneNode();
        clone.srcObject = element.srcObject;
        return { video: clone, source };
    }
    createConnectionInstance(options) {
        return this.connections[options.type] = new GroupCallConnectionInstance(Object.assign({ groupCall: this, log: this.log.bindPrefix(options.type), managers: this.managers }, options));
    }
    changeRaiseHand(raise) {
        return this.editParticipant(this.participant, { raiseHand: raise });
    }
    async startScreenSharingInternal() {
        try {
            const type = 'presentation';
            const stream = await getScreenStream(getScreenConstraints());
            // The screen-picker can stay open for seconds; the user can hang up
            // before it resolves. hangUp() already walked this.connections and never
            // saw the presentation connection (it didn't exist yet), so building it
            // now would leave the screen capture live forever — release and bail.
            if (this.isClosing) {
                stream.getTracks().forEach((t) => stopTrack(t));
                return;
            }
            const streamManager = new StreamManager();
            const connectionInstance = this.createConnectionInstance({
                streamManager,
                type,
                options: {
                    type
                }
            });
            const connection = connectionInstance.createPeerConnection();
            connection.addEventListener('negotiationneeded', () => {
                connectionInstance.negotiate();
            });
            stream.getVideoTracks()[0].addEventListener('ended', () => {
                if (this.connections.presentation) { // maybe user has stopped screensharing through browser's ui
                    this.stopScreenSharing();
                }
            }, { once: true });
            connectionInstance.createDescription();
            connectionInstance.addInputVideoStream(stream);
        }
        catch (err) {
            this.log.error('start screen sharing error', err);
        }
    }
    startScreenSharing() {
        var _a;
        return (_a = this.startScreenSharingPromise) !== null && _a !== void 0 ? _a : (this.startScreenSharingPromise = this.startScreenSharingInternal().finally(() => {
            this.startScreenSharingPromise = undefined;
        }));
    }
    stopScreenSharing() {
        const connectionInstance = this.connections.presentation;
        if (!connectionInstance) {
            return Promise.resolve();
        }
        delete this.connections.presentation;
        this.unpinSource('presentation');
        connectionInstance.closeConnectionAndStream(true);
        delete this.participant.presentation;
        this.managers.appGroupCallsManager.saveApiParticipant(this.id, this.participant);
        return this.managers.appGroupCallsManager.leaveGroupCallPresentation(this.id);
    }
    toggleScreenSharing() {
        if (this.isSharingScreen) {
            return this.stopScreenSharing();
        }
        else {
            return this.startScreenSharing();
        }
    }
    async startVideoSharingInternal() {
        const constraints = {
            video: getVideoConstraints()
        };
        try {
            const stream = await getStream(constraints, false);
            // The call can be hung up during the `getUserMedia` window. After that
            // cleanup() has already run streamManager.stop(), so adding this stream
            // would leak the camera (LED stuck on) — release it instead.
            if (this.isClosing) {
                stream.getTracks().forEach((t) => stopTrack(t));
                return;
            }
            const connectionInstance = this.connections.main;
            connectionInstance.addInputVideoStream(stream);
            await this.editParticipant(this.participant, {
                videoPaused: false,
                videoStopped: false
            });
        }
        catch (err) {
            this.log.error('startVideoSharing error', err, constraints);
        }
    }
    startVideoSharing() {
        var _a;
        return (_a = this.startVideoSharingPromise) !== null && _a !== void 0 ? _a : (this.startVideoSharingPromise = this.startVideoSharingInternal().finally(() => {
            this.startVideoSharingPromise = undefined;
        }));
    }
    async stopVideoSharing() {
        const connectionInstance = this.connections.main;
        const track = connectionInstance.streamManager.inputStream.getVideoTracks()[0];
        if (!track) {
            return;
        }
        stopTrack(track);
        // `stopTrack` only flips `readyState` to "ended"; the StreamItem and the
        // track stay in `streamManager` until the asynchronous `ended` event
        // listener fires later. We do it synchronously here so that:
        //   1. `isSharingVideo` (which reads streamManager.items) flips to
        //      `false` immediately — without this, a fast follow-up
        //      toggleVideoSharing() click reads stale `true` and ends up calling
        //      stopVideoSharing() again instead of startVideoSharing(), and the
        //      toggle "does nothing".
        //   2. `appendToConference` below iterates `inputStream.getTracks()` to
        //      pick a replacement; if the stopped track is still listed, it
        //      replaces senders with the stopped track instead of `undefined`
        //      (the "clear sender" comment) — and remote sees a frozen frame
        //      until the next negotiation. Removing it makes `findIndex` return
        //      -1, so `appendToConference` correctly clears the sender.
        // The async `ended` listener still fires later; removeTrack is idempotent.
        connectionInstance.streamManager.removeTrack(track);
        connectionInstance.streamManager.appendToConference(connectionInstance.description); // clear sender track
        await this.editParticipant(this.participant, {
            videoStopped: true
        });
    }
    toggleVideoSharing() {
        if (this.isSharingVideo) {
            return this.stopVideoSharing();
        }
        else {
            return this.startVideoSharing();
        }
    }
    // CallInstanceBase hook for mid-call device swap. Walks every connection
    // we own (main + presentation) so screen-sharing keeps working when the
    // user picks a different camera while presenting. Quietly skips
    // connections that aren't up yet — the next negotiation will pick up the
    // new track from streamManager.appendToConference instead.
    replaceSenderTrack(kind, oldTrack, newTrack) {
        for (const type in this.connections) {
            const connectionInstance = this.connections[type];
            const connection = connectionInstance === null || connectionInstance === void 0 ? void 0 : connectionInstance.connection;
            if (!connection)
                continue;
            for (const sender of connection.getSenders()) {
                if (sender.track === oldTrack) {
                    sender.replaceTrack(newTrack).catch((err) => { var _a, _b; return (_b = (_a = this.log) === null || _a === void 0 ? void 0 : _a.warn) === null || _b === void 0 ? void 0 : _b.call(_a, 'replaceSenderTrack', err); });
                }
            }
        }
    }
    async hangUp(discard = false, rejoin = false, isDiscarded = false) {
        let source;
        try {
            source = this.connections.main.sources.audio.source;
        }
        catch (err) {
            source = 0;
        }
        for (const type in this.connections) {
            const connection = this.connections[type];
            connection.closeConnectionAndStream(!rejoin);
        }
        this.dispatchEvent('state', this.state);
        if (isDiscarded) {
            return;
        }
        if (!rejoin) {
            const d = discard || source;
            await this.managers.appGroupCallsManager.hangUp(this.id, d);
        }
    }
    tryAddTrack(options) {
        const { description } = this;
        const source = super.tryAddTrack(options);
        if (options.type === 'output') {
            const entry = description.getEntryBySource(+source);
            this.getParticipantByPeerId(entry.peerId).then((participant) => {
                if (participant) {
                    rootScope.dispatchEvent('group_call_participant', { groupCallId: this.id, participant });
                }
            });
        }
        return source;
    }
    async editParticipant(participant, options) {
        if (!Object.keys(options).length) {
            return;
        }
        // let processUpdate = true;
        if (participant) {
            // const {currentGroupCall} = this;
            // const isCurrentCall = currentGroupCall?.id === groupCallId;
            const isCurrentCall = true;
            const isUpdatingMeInCurrentCall = isCurrentCall && participant.pFlags.self;
            if (isUpdatingMeInCurrentCall) {
                if (options.muted !== undefined && !this.isSharingAudio) {
                    delete options.muted;
                    if (!Object.keys(options).length) {
                        return;
                    }
                }
            }
            // if(isCurrentCall) {
            const muted = options.muted;
            if (muted !== undefined) {
                /* const isAdmin = appChatsManager.hasRights(currentGroupCall.chatId, 'manage_call');
                  if(isAdmin) {
                    if(muted) {
                      participant.pFlags.muted = true;
                      delete participant.pFlags.can_self_unmute;
                    } else {
                      participant.pFlags.can_self_unmute = true;
                    }
                  } else  */ if (participant.pFlags.self) {
                    if (muted) {
                        participant.pFlags.muted = true;
                    }
                    else if (participant.pFlags.can_self_unmute) {
                        delete participant.pFlags.muted;
                    }
                } /*  else {
                    if(muted) {
                      participant.pFlags.muted_by_you = true;
                    } else {
                      delete participant.pFlags.muted_by_you;
                    }
                  } */
            }
            // }
            /* const a: [keyof GroupCallParticipant['pFlags'], keyof typeof options][] = [
              ['muted', 'muted']
            ];
      
            a.forEach(([key, optionKey]) => {
              const value = options[optionKey];
              if(value === undefined) {
                return;
              }
      
              if(value) {
                participant.pFlags[key] = true;
              } else {
                delete participant.pFlags[key];
              }
            }); */
            if (options.raiseHand !== undefined) {
                if (options.raiseHand)
                    participant.raise_hand_rating = '1';
                else
                    delete participant.raise_hand_rating;
            }
            if (isUpdatingMeInCurrentCall) {
                if (options.videoStopped !== undefined) {
                    if (options.videoStopped)
                        delete participant.video;
                    else
                        participant.video = generateSelfVideo(this.connections.main.sources.video);
                }
                if (!participant.pFlags.muted && participant.pFlags.can_self_unmute) {
                    this.setMuted(false);
                }
                this.dispatchEvent('state', this.state);
            }
            // rootScope.dispatchEvent('group_call_participant', {groupCallId, participant});
            /* if(participant.pFlags.self) {
              processUpdate = false;
            } */
        }
        return this.managers.appGroupCallsManager.editParticipant(this.id, participant, options);
    }
    onParticipantUpdate(participant, doNotDispatchParticipantUpdate) {
        var _a;
        const connectionInstance = this.connections.main;
        const { connection, description } = connectionInstance;
        const peerId = getPeerId(participant.peer);
        const hasLeft = !!participant.pFlags.left;
        const oldSsrcs = this.participantsSsrcs.get(peerId) || [];
        if (participant.presentation && !hasLeft) {
            const { source } = makeSsrcFromParticipant(participant, 'video', participant.presentation.source_groups, participant.presentation.endpoint);
            if (!this.hadAutoPinnedSources.has(source)) {
                this.hadAutoPinnedSources.add(source);
                this.pinSource(participant.pFlags.self ? 'presentation' : source);
            }
        }
        if (participant.pFlags.self) {
            this.participant = participant;
            if (connectionInstance.sources.audio.source !== participant.source) {
                this.hangUp();
            }
            let mute = false;
            if (!participant.pFlags.can_self_unmute) {
                this.stopScreenSharing();
                this.stopVideoSharing();
                mute = true;
            }
            else if (participant.pFlags.muted) {
                mute = true;
            }
            if (mute) {
                this.setMuted(true);
            }
            if (doNotDispatchParticipantUpdate !== peerId) {
                this.dispatchEvent('state', this.state);
            }
            return;
        }
        const ssrcs = hasLeft ? [] : makeSsrcsFromParticipant(participant);
        if (!hasLeft) {
            this.participantsSsrcs.set(peerId, ssrcs);
        }
        else {
            this.participantsSsrcs.delete(peerId);
        }
        // For e2e conferences: map every SFU SSRC for this participant to their
        // Telegram user_id so recv RTCRtpScriptTransform handlers can look up
        // the correct Ed25519 public key for signature verification. The
        // TdE2E "user_id" IS the Telegram user_id — same value namespace.
        if (this.e2e && ((_a = participant.peer) === null || _a === void 0 ? void 0 : _a._) === 'peerUser') {
            const userId = BigInt(participant.peer.user_id);
            if (hasLeft) {
                let changed = false;
                for (const ssrc of oldSsrcs) {
                    if (ssrc.source && this.e2eUserBySsrc.delete(ssrc.source >>> 0))
                        changed = true;
                }
                if (changed)
                    this.syncSsrcMapToWorker();
            }
            else {
                for (const ssrc of ssrcs) {
                    if (ssrc.source)
                        this.registerE2eUserSsrc(userId, ssrc.source);
                }
            }
        }
        // const TEST_OLD = false;
        const modifiedTypes = new Set();
        oldSsrcs.forEach((oldSsrc) => {
            const oldSource = oldSsrc.source;
            const newSsrc = ssrcs.find((ssrc) => ssrc.source === oldSource);
            if (!newSsrc) {
                this.unpinSource(oldSource);
                const oldEntry = description.getEntryBySource(oldSource);
                if (oldEntry && oldEntry.direction !== 'inactive') {
                    oldEntry.setDirection('inactive');
                    modifiedTypes.add(oldEntry.type);
                }
            }
        });
        ssrcs.forEach((ssrc) => {
            let entry = description.getEntryBySource(ssrc.source);
            if (entry) {
                if (entry.direction === 'inactive') {
                    entry.setDirection(entry.originalDirection);
                    modifiedTypes.add(entry.type);
                }
                return;
            }
            entry = description.createEntry(ssrc.type);
            description.setEntrySource(entry, ssrc.sourceGroups || ssrc.source);
            description.setEntryPeerId(entry, peerId);
            // if(TEST_OLD) {
            //   description.bundleMids.push(entry.mid);
            //   entry.setDirection('recvonly');
            // } else {
            ssrc.type === 'video' && entry.setEndpoint(ssrc.endpoint);
            entry.createTransceiver(connection, { direction: 'recvonly' });
            // Conference (e2e) only: attach the receive-side RTCRtpScriptTransform
            // RIGHT NOW — in the gap between createTransceiver and the next
            // negotiate() that binds the decoder. This is the only window Chrome
            // accepts a recv transform, mirroring the sender-side constraint.
            // Attaching it later (in the connection's `track` event, after the
            // decoder has produced its first frame) makes Chrome silently bypass it
            // — frames reach the decoder still encrypted and the peer hears noise
            // (the long-standing "recv pumps ~5 frames then halts" symptom). One
            // transceiver per SSRC (this loop) ⇒ one decoder + one transform per
            // remote stream, exactly like the legacy SFU path: the server signals
            // only SSRCs, we mint the m-lines. No-op for legacy voice chats —
            // attachE2eRecvTransform returns early unless `this.e2e` is set.
            this.attachE2eRecvTransform(entry.transceiver.receiver, entry.type === 'video' ? 'video' : 'audio');
            // }
            modifiedTypes.add(entry.type);
        });
        /* if(TEST_OLD) {
          this.setRemoteOffer({
            connection,
            description,
            ssrcs
          });
        } else  */ if (modifiedTypes.size) {
            if (modifiedTypes.has('video')) {
                connectionInstance.updateConstraints = true;
            }
            connectionInstance.negotiateThrottled();
        }
    }
}
