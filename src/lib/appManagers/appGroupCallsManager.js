/*
 * Originally from:
 * https://github.com/evgeny-nadymov/telegram-react
 * Copyright (C) 2018 Evgeny Nadymov
 * https://github.com/evgeny-nadymov/telegram-react/blob/master/LICENSE
 */
import safeReplaceObject from '@helpers/object/safeReplaceObject';
import { nextRandomUint, randomLong } from '@helpers/random';
import { NULL_PEER_ID } from '@appManagers/constants';
import { AppManager } from '@appManagers/manager';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import assumeType from '@helpers/assumeType';
import { parseVideoStreamInfo } from '@lib/calls/videoStreamInfo';
import { fromTelegramSource, toTelegramSource } from '@lib/calls/utils';
const GET_PARTICIPANTS_LIMIT = 100;
function getGroupCallId(call) {
    return (call === null || call === void 0 ? void 0 : call.id) !== undefined ? call.id : call;
}
export class AppGroupCallsManager extends AppManager {
    // private doNotDispatchParticipantUpdate: PeerId;
    after() {
        this.name = 'GROUP-CALLS';
        this.groupCalls = new Map();
        this.participants = new Map();
        this.nextOffsets = new Map();
        this.cachedStreamChannels = new Map();
        this.joinAsCache = new Map();
        this.joinAsRequests = new Map();
        this.groupCallStars = new Map();
        this.groupCallMessages = new Map();
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateGroupCall: (update) => {
                this.saveGroupCall(update.call, this.appPeersManager.getPeerId(update.peer));
            },
            updateGroupCallParticipants: (update) => {
                const call = update.call;
                this.saveGroupCall(call);
                // this.getGroupCallFull(update.call.id, true); // ! WARNING TEMP
                this.saveApiParticipants(call.id, update.participants);
            },
            updateGroupCallMessage: (update) => {
                this.saveGroupCallMessage(update.call, update.message);
            },
            updateGroupCallEncryptedMessage: (update) => {
                this.rootScope.dispatchEvent('group_call_encrypted_message', {
                    groupCallId: getGroupCallId(update.call),
                    call: update.call,
                    fromId: getPeerId(update.from_id),
                    encryptedMessage: update.encrypted_message
                });
            },
            updateDeleteGroupCallMessages: (update) => {
                this.deleteCachedGroupCallMessages(update.call, update.messages);
            }
        });
        this.rootScope.addEventListener('group_call_update', (groupCall) => {
            if (groupCall._ === 'groupCallDiscarded') {
                this.participants.delete(groupCall.id);
                this.groupCallMessages.delete(String(groupCall.id));
            }
        });
    }
    getCachedParticipants(groupCallId) {
        let participants = this.participants.get(groupCallId);
        if (!participants) {
            this.participants.set(groupCallId, participants = new Map());
        }
        return participants;
    }
    prepareToSavingNextOffset(groupCallId) {
        const nextOffsetsMap = this.nextOffsets;
        const setNextOffset = (newNextOffset) => {
            if (nextOffsetsMap.get(groupCallId) === nextOffset) {
                nextOffsetsMap.set(groupCallId, newNextOffset);
            }
        };
        const nextOffset = nextOffsetsMap.get(groupCallId);
        return {
            nextOffset,
            setNextOffset
        };
    }
    saveApiParticipant(groupCallId, participant, skipCounterUpdating) {
        const participants = this.getCachedParticipants(groupCallId);
        const peerId = getPeerId(participant.peer);
        const oldParticipant = participants.get(peerId);
        const hasLeft = participant.pFlags.left;
        if (!oldParticipant && hasLeft) {
            return;
        }
        // * fix missing flag
        if (!participant.pFlags.muted && !participant.pFlags.can_self_unmute) {
            participant = Object.assign({}, participant, {
                pFlags: Object.assign({}, participant.pFlags, { can_self_unmute: true })
            });
        }
        participants.set(peerId, participant);
        // if(!skipCounterUpdating) {
        const groupCall = this.getGroupCall(groupCallId);
        if ((groupCall === null || groupCall === void 0 ? void 0 : groupCall._) === 'groupCall') {
            let modified = false;
            if (hasLeft) {
                --groupCall.participants_count;
                modified = true;
            }
            else if (participant.pFlags.just_joined && !oldParticipant && !participant.pFlags.self) {
                ++groupCall.participants_count;
                modified = true;
            }
            if (modified) {
                this.rootScope.dispatchEvent('group_call_update', groupCall);
            }
        }
        // }
        if (hasLeft) {
            participants.delete(peerId);
        }
        if (oldParticipant || true /*  && this.doNotDispatchParticipantUpdate !== peerId */) {
            this.rootScope.dispatchEvent('group_call_participant', {
                groupCallId,
                participant
            });
        }
    }
    announceParticipant(groupCallId, peerId) {
        const participant = this.getCachedParticipants(groupCallId).get(peerId);
        if (participant) {
            this.rootScope.dispatchEvent('group_call_participant', { groupCallId, participant });
        }
    }
    saveApiParticipants(groupCallId, apiParticipants, skipCounterUpdating) {
        if (apiParticipants.saved)
            return;
        apiParticipants.saved = true;
        apiParticipants.forEach((p) => this.saveApiParticipant(groupCallId, p, skipCounterUpdating));
    }
    async editParticipant(groupCallId, participant, options = {}) {
        const participantPeerId = getPeerId(participant.peer);
        const previous = this.getCachedParticipants(groupCallId).get(participantPeerId) || participant;
        const isSelf = !!previous.pFlags?.self;
        const canSelfUnmute = !!previous.pFlags?.can_self_unmute;
        const nextFlags = Object.assign({}, previous.pFlags);
        const nextParticipant = Object.assign({}, previous, { pFlags: nextFlags });
        if (options.muted !== undefined && isSelf) {
            if (options.muted) {
                nextFlags.muted = true;
            }
            else if (canSelfUnmute) {
                delete nextFlags.muted;
            }
        }
        if (options.raiseHand !== undefined) {
            if (options.raiseHand) {
                nextParticipant.raise_hand_rating = '1';
            }
            else {
                delete nextParticipant.raise_hand_rating;
            }
        }
        if (isSelf && options.videoStopped !== undefined) {
            if (options.videoStopped) {
                delete nextParticipant.video;
            }
            else if (options.selfVideo !== undefined) {
                nextParticipant.video = options.selfVideo;
            }
        }
        this.saveApiParticipant(groupCallId, nextParticipant);
        const peerId = isSelf ? NULL_PEER_ID : participantPeerId;
        try {
            const updates = await this.apiManager.invokeApiSingle('phone.editGroupCallParticipant', {
                call: this.getGroupCallInput(groupCallId),
                participant: peerId === NULL_PEER_ID ? this.appPeersManager.getInputPeerSelf() : this.appPeersManager.getInputPeerById(peerId),
                muted: options.muted,
                volume: options.volume,
                raise_hand: options.raiseHand,
                video_paused: options.videoPaused,
                video_stopped: options.videoStopped,
                presentation_paused: options.presentationPaused
            });
            this.apiUpdatesManager.processUpdateMessage(updates);
        }
        catch (err) {
            this.saveApiParticipant(groupCallId, previous);
            throw err;
        }
    }
    getGroupCall(id) {
        return this.groupCalls.get(id);
    }

    // Check active WebRTC sources; Telegram represents UInt32 SSRCs as signed int.
    async checkGroupCall(id, sources) {
        const normalizedSources = [...new Set((sources || []).map((source) => source >>> 0))];
        if (!normalizedSources.length) {
            return [];
        }
        try {
            const result = await this.apiManager.invokeApiSingle('phone.checkGroupCall', {
                call: this.getGroupCallInput(id),
                sources: normalizedSources.map(toTelegramSource)
            }, { noErrorBox: true });
            return (result || []).map(fromTelegramSource);
        }
        catch (error) {
            // An empty answer makes the caller rejoin, matching official clients.
            this.log.warn('checkGroupCall failed', error);
            return [];
        }
    }

    // Resolve identities allowed by the server for a group-call join.
    async getGroupCallJoinAs(peerId, overwrite = false) {
        const key = String(getPeerId(peerId));
        const cached = this.joinAsCache.get(key);
        if (cached && !overwrite) {
            return cached;
        }
        const pending = this.joinAsRequests.get(key);
        if (pending && !overwrite) {
            return pending;
        }
        const request = this.apiManager.invokeApiSingleProcess({
            method: 'phone.getGroupCallJoinAs',
            params: {
                peer: this.appPeersManager.getInputPeerById(getPeerId(peerId))
            },
            options: { overwrite, noErrorBox: true },
            processResult: (result) => {
                this.appPeersManager.saveApiPeers(result);
                const peerIds = (result.peers || []).map((peer) => getPeerId(peer)).filter((id) => id !== NULL_PEER_ID);
                const fullChat = this.appProfileManager.getCachedFullChat(getPeerId(peerId).toChatId());
                const defaultJoinAs = fullChat === null || fullChat === void 0 ? void 0 : fullChat.groupcall_default_join_as;
                return {
                    peerIds,
                    peers: result.peers || [],
                    defaultPeerId: defaultJoinAs ? getPeerId(defaultJoinAs) : undefined
                };
            }
        });
        this.joinAsRequests.set(key, request);
        request.then((result) => this.joinAsCache.set(key, result), () => undefined).then(() => {
            if (this.joinAsRequests.get(key) === request) {
                this.joinAsRequests.delete(key);
            }
        }, () => undefined);
        return request;
    }

    async getPreferredGroupCallJoinAs(peerId, overwrite = false) {
        const chatPeerId = getPeerId(peerId);
        const result = await this.getGroupCallJoinAs(chatPeerId, overwrite);
        const allowed = new Set(result.peerIds.map((id) => String(id)));
        if (result.defaultPeerId && allowed.has(String(result.defaultPeerId))) {
            return result.defaultPeerId;
        }
        return this.appPeersManager.peerId;
    }

    // Persist the identity used for future voice-chat joins.
    async saveDefaultGroupCallJoinAs(peerId, joinAsPeerId) {
        const chatPeerId = getPeerId(peerId);
        const joinAs = getPeerId(joinAsPeerId);
        const result = await this.apiManager.invokeApiSingle('phone.saveDefaultGroupCallJoinAs', {
            peer: this.appPeersManager.getInputPeerById(chatPeerId),
            join_as: joinAs === this.appPeersManager.peerId ? this.appPeersManager.getInputPeerSelf() : this.appPeersManager.getInputPeerById(joinAs)
        });
        if (result) {
            const fullChat = this.appProfileManager.getCachedFullChat(chatPeerId.toChatId());
            if (fullChat) {
                this.appProfileManager.modifyCachedFullChat(chatPeerId.toChatId(), (cached) => {
                    cached.groupcall_default_join_as = this.appPeersManager.getOutputPeer(joinAs);
                });
            }
            const cached = this.joinAsCache.get(String(chatPeerId));
            if (cached) {
                cached.defaultPeerId = joinAs;
            }
        }
        return result;
    }
    async getGroupCallFull(id, override) {
        const call = this.getGroupCall(id);
        if (call && call._ !== 'inputGroupCall' && !override) {
            return call;
        }
        const limit = this.getCachedParticipants(id).size ? 0 : GET_PARTICIPANTS_LIMIT;
        return this.apiManager.invokeApiSingleProcess({
            method: 'phone.getGroupCall',
            params: {
                call: this.getGroupCallInput(id),
                limit
            },
            processResult: (groupCall) => {
                // ? maybe I should save group call after participants so I can avoid passing the 'skipCounterUpdating' flag ?
                this.appUsersManager.saveApiUsers(groupCall.users);
                this.appChatsManager.saveApiChats(groupCall.chats);
                this.saveApiParticipants(id, groupCall.participants, true);
                const call = this.saveGroupCall(groupCall.call);
                if (limit && this.nextOffsets.get(id) === undefined) {
                    this.nextOffsets.set(id, groupCall.participants_next_offset);
                }
                return call;
            }
        });
    }
    saveGroupCall(call, peerId) {
        const oldCall = this.groupCalls.get(call.id);
        const shouldUpdate = call._ !== 'inputGroupCall' && (!oldCall || oldCall._ !== 'groupCallDiscarded');
        if (oldCall) {
            if (shouldUpdate) {
                safeReplaceObject(oldCall, call);
            }
            call = oldCall;
        }
        else {
            this.groupCalls.set(call.id, call);
        }
        if (shouldUpdate) {
            this.rootScope.dispatchEvent('group_call_update', call);
        }
        return call;
    }
    async createGroupCall(chatId, scheduleDate, title, rtmp = false) {
        const updates = await this.apiManager.invokeApi('phone.createGroupCall', {
            peer: this.appPeersManager.getInputPeerById(chatId.toPeerId(true)),
            random_id: nextRandomUint(32),
            schedule_date: scheduleDate,
            title,
            rtmp_stream: rtmp
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        const update = updates.updates.find((update) => update._ === 'updateGroupCall');
        return update.call;
    }

    // Start a scheduled voice chat immediately and reconcile its update set.
    async startScheduledGroupCall(id) {
        const updates = await this.apiManager.invokeApi('phone.startScheduledGroupCall', {
            call: this.getGroupCallInput(id)
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return this.getGroupCall(id);
    }

    // Subscribe or unsubscribe this account from a scheduled start notification.
    async toggleGroupCallStartSubscription(id, subscribed) {
        const updates = await this.apiManager.invokeApi('phone.toggleGroupCallStartSubscription', {
            call: this.getGroupCallInput(id),
            subscribed
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return this.getGroupCall(id);
    }

    // Update the title; the resulting updateGroupCall is the source of truth.
    async editGroupCallTitle(id, title) {
        const updates = await this.apiManager.invokeApi('phone.editGroupCallTitle', {
            call: this.getGroupCallInput(id),
            title
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return this.getGroupCall(id);
    }

    // Send one or more users an invitation to the active group call.
    async inviteToGroupCall(id, userIds) {
        const users = [...new Set((userIds || []).map((userId) => getPeerId(userId).toUserId()))]
            .map((userId) => this.appUsersManager.getUserInput(userId));
        if (!users.length) {
            return;
        }
        const updates = await this.apiManager.invokeApi('phone.inviteToGroupCall', {
            call: this.getGroupCallInput(id),
            users
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return updates;
    }

    // Fetch stars donated to the call; this is lazy and never blocks chat opening.
    getGroupCallStars(id, overwrite = false) {
        const key = String(id);
        if (!overwrite && this.groupCallStars.has(key)) {
            return this.groupCallStars.get(key);
        }
        const promise = this.apiManager.invokeApiSingleProcess({
            method: 'phone.getGroupCallStars',
            params: { call: this.getGroupCallInput(id) },
            options: { noErrorBox: true },
            processResult: (result) => {
                this.appUsersManager.saveApiUsers(result.users);
                this.appChatsManager.saveApiChats(result.chats);
                return result;
            }
        });
        this.groupCallStars.set(key, promise);
        promise.then((result) => this.groupCallStars.set(key, Promise.resolve(result)), () => undefined).then(() => {
            if (this.groupCallStars.get(key) === promise) {
                this.groupCallStars.delete(key);
            }
        }, () => undefined);
        return promise;
    }

    // Persist the sender identity for plain group-call messages.
    saveDefaultGroupCallSendAs(id, sendAsPeerId) {
        const sendAs = getPeerId(sendAsPeerId);
        return this.apiManager.invokeApiSingle('phone.saveDefaultSendAs', {
            call: this.getGroupCallInput(id),
            send_as: sendAs === this.appPeersManager.peerId ? this.appPeersManager.getInputPeerSelf() : this.appPeersManager.getInputPeerById(sendAs)
        });
    }

    // Send text/entities over the server-backed group-call chat.
    async sendGroupCallMessage(id, options = {}) {
        const message = typeof options.message === 'string' ? {
            _: 'textWithEntities',
            text: options.message,
            entities: options.entities || []
        } : options.message;
        if (!message || !message.text) {
            throw new Error('Group call message must contain text');
        }
        const params = {
            call: this.getGroupCallInput(id),
            random_id: options.randomId || randomLong(),
            message,
            allow_paid_stars: options.allowPaidStars,
            send_as: options.sendAsPeerId ?
                (getPeerId(options.sendAsPeerId) === this.appPeersManager.peerId ?
                    this.appPeersManager.getInputPeerSelf() :
                    this.appPeersManager.getInputPeerById(getPeerId(options.sendAsPeerId))) :
                undefined
        };
        const updates = await this.apiManager.invokeApi('phone.sendGroupCallMessage', params);
        this.apiUpdatesManager.processUpdateMessage(updates);
        return updates;
    }

    // Conference-only encrypted chat transport; plaintext is never exposed here.
    sendGroupCallEncryptedMessage(id, encryptedMessage) {
        return this.apiManager.invokeApi('phone.sendGroupCallEncryptedMessage', {
            call: this.getGroupCallInput(id),
            encrypted_message: encryptedMessage
        });
    }

    // Delete selected messages; updateDeleteGroupCallMessages removes them locally.
    async deleteGroupCallMessages(id, messageIds, reportSpam = false) {
        const messages = [...new Set((messageIds || []).map((messageId) => Number(messageId)))];
        if (!messages.length) {
            return;
        }
        const updates = await this.apiManager.invokeApi('phone.deleteGroupCallMessages', {
            report_spam: reportSpam,
            call: this.getGroupCallInput(id),
            messages
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return updates;
    }

    // Delete every message authored by a participant; update-driven rollback is automatic.
    async deleteGroupCallParticipantMessages(id, participantPeerId, reportSpam = false) {
        const participant = getPeerId(participantPeerId);
        const updates = await this.apiManager.invokeApi('phone.deleteGroupCallParticipantMessages', {
            report_spam: reportSpam,
            call: this.getGroupCallInput(id),
            participant: participant === this.appPeersManager.peerId ? this.appPeersManager.getInputPeerSelf() : this.appPeersManager.getInputPeerById(participant)
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return updates;
    }

    getCachedGroupCallMessages(id) {
        return [...(this.groupCallMessages.get(String(id)) || new Map()).values()].sort((a, b) => {
            const date = (a.date || 0) - (b.date || 0);
            return date || (a.id || 0) - (b.id || 0);
        });
    }

    saveGroupCallMessage(call, message) {
        const groupCallId = getGroupCallId(call);
        let messages = this.groupCallMessages.get(String(groupCallId));
        if (!messages) {
            messages = new Map();
            this.groupCallMessages.set(String(groupCallId), messages);
        }
        messages.set(String(message.id), message);
        this.rootScope.dispatchEvent('group_call_message', {
            groupCallId,
            message
        });
        return message;
    }

    deleteCachedGroupCallMessages(call, messageIds) {
        const groupCallId = getGroupCallId(call);
        const messages = this.groupCallMessages.get(String(groupCallId));
        const ids = messageIds || [];
        ids.forEach((messageId) => messages === null || messages === void 0 ? void 0 : messages.delete(String(messageId)));
        this.rootScope.dispatchEvent('group_call_messages_deleted', {
            groupCallId,
            messageIds: ids
        });
    }
    getGroupCallInput(id) {
        const groupCall = this.getGroupCall(id);
        if (!groupCall)
            throw new Error(`Group call ${id} not found`);
        return {
            _: 'inputGroupCall',
            id: groupCall.id,
            access_hash: groupCall.access_hash
        };
    }
    // public generateSelfParticipant(): GroupCallParticipant {
    //   const mainSources = this.currentGroupCall.connections.main.sources;
    //   const presentationSources = this.currentGroupCall.connections.presentation?.sources;
    //   return {
    //     _: 'groupCallParticipant',
    //     pFlags: {
    //       can_self_unmute: true,
    //       self: true
    //     },
    //     source: mainSources.audio.source,
    //     video: this.generateSelfVideo(mainSources.video),
    //     presentation: presentationSources && this.generateSelfVideo(presentationSources.video, presentationSources.audio?.source),
    //     date: tsNow(true),
    //     peer: this.appPeersManager.getOutputPeer(rootScope.myId)
    //   };
    // }
    async getGroupCallParticipants(id) {
        const { nextOffset, setNextOffset } = this.prepareToSavingNextOffset(id);
        if (nextOffset !== '') {
            await this.apiManager.invokeApiSingleProcess({
                method: 'phone.getGroupParticipants',
                params: {
                    call: this.getGroupCallInput(id),
                    ids: [],
                    sources: [],
                    offset: nextOffset || '',
                    limit: GET_PARTICIPANTS_LIMIT
                },
                processResult: (groupCallParticipants) => {
                    const newNextOffset = groupCallParticipants.count === groupCallParticipants.participants.length ? '' : groupCallParticipants.next_offset;
                    this.appChatsManager.saveApiChats(groupCallParticipants.chats);
                    this.appUsersManager.saveApiUsers(groupCallParticipants.users);
                    this.saveApiParticipants(id, groupCallParticipants.participants);
                    setNextOffset(newNextOffset);
                }
            });
        }
        return {
            participants: this.getCachedParticipants(id),
            isEnd: this.nextOffsets.get(id) === ''
        };
    }
    /**
     * The call plus the first `limit` participant peers — everything the chat
     * topbar plate needs to render (title, counter, avatar stack) in one hop,
     * without shipping the whole participants map across the worker boundary.
     *
     * `getGroupCallFull` short-circuits on an already-cached call, so the roster
     * can still be empty after it resolves — fall back to an explicit fetch then.
     */
    async getGroupCallPreview(id, limit) {
        const call = await this.getGroupCallFull(id);
        if (call._ !== 'groupCall') {
            return { call, peerIds: [] };
        }
        let participants = this.getCachedParticipants(id);
        if (!participants.size) {
            ({ participants } = await this.getGroupCallParticipants(id));
        }
        const peerIds = [];
        for (const peerId of participants.keys()) {
            if (peerIds.length >= limit)
                break;
            peerIds.push(peerId);
        }
        return { call, peerIds };
    }
    /**
     * Re-fetch the full SFU participant list and reconcile it against our cache.
     *
     * Conferences (TdE2E) don't get reliable `updateGroupCallParticipants` pushes
     * the way legacy voice chats do — the official clients drive conference
     * membership off the e2e blockchain and poll the SFU for the matching
     * participant objects (tdesktop `trackParticipantsWithAccess`, Android
     * `ConferenceCall.checkParticipants`). Without an equivalent here the count +
     * roster freeze at their connect-time snapshot. `GroupCallInstance` calls this
     * on a timer and whenever the e2e group_state changes.
     *
     * Unlike `getGroupCallParticipants`, this always does a fresh fetch (it
     * ignores the pagination cursor) and additionally marks cached participants
     * that are no longer present as `left`, so leaves propagate too.
     */
    refreshConferenceParticipants(id) {
        const groupCall = this.getGroupCall(id);
        if (!groupCall || groupCall._ !== 'groupCall') {
            // No cached call → can't build the input (getGroupCallInput throws), so
            // there's nothing to fetch. Report `false` so the instance's watchdog
            // sees the roster sync isn't actually running and can re-hydrate.
            return Promise.resolve(false);
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'phone.getGroupParticipants',
            params: {
                call: this.getGroupCallInput(id),
                ids: [],
                sources: [],
                offset: '',
                limit: GET_PARTICIPANTS_LIMIT
            },
            processResult: (result) => {
                this.appChatsManager.saveApiChats(result.chats);
                this.appUsersManager.saveApiUsers(result.users);
                const cached = this.getCachedParticipants(id);
                const freshPeerIds = new Set(result.participants.map((p) => getPeerId(p.peer)));
                // Reconcile leaves: a cached participant absent from the fresh list has
                // left. Only safe when we fetched the WHOLE list in one page — with a
                // truncated page we'd wrongly evict everyone past the first 100.
                const gotFullList = result.participants.length >= result.count ||
                    result.participants.length < GET_PARTICIPANTS_LIMIT;
                if (gotFullList) {
                    // Snapshot the entries first — saveApiParticipant mutates the map.
                    for (const [peerId, participant] of [...cached]) {
                        if (participant.pFlags.self || freshPeerIds.has(peerId)) {
                            continue;
                        }
                        // Mirror the shape a server `left` update would carry. This drives
                        // group_call_participant (roster removal) + the count decrement.
                        this.saveApiParticipant(id, Object.assign(Object.assign({}, participant), { pFlags: Object.assign(Object.assign({}, participant.pFlags), { left: true }) }));
                    }
                }
                // Apply the fresh list — adds late joiners (and their SSRCs, so the
                // conference recv transceivers get created) and refreshes muted/video
                // state. A fresh array isn't flagged `saved`, so it isn't skipped.
                //
                // Skip our own participant: re-dispatching it would run the controller's
                // onParticipantUpdate(self) on every poll, whose `source !== participant.source`
                // guard tears the whole call down (hangUp) if the server's snapshot of our
                // source ever lags the live connection — surfacing as "I get dropped when
                // someone joins". Self is added once on connect and managed locally; the
                // count below still comes from the server total (which includes self).
                this.saveApiParticipants(id, result.participants.filter((p) => !p.pFlags.self));
                // Server count is authoritative — the per-participant +/- bookkeeping in
                // saveApiParticipant can't see joins (no `just_joined` on a poll).
                if (groupCall.participants_count !== result.count) {
                    groupCall.participants_count = result.count;
                    this.rootScope.dispatchEvent('group_call_update', groupCall);
                }
            }
        }).then(() => true);
    }
    hangUp(id, discard) {
        const groupCallInput = this.getGroupCallInput(id);
        let promise;
        if (typeof (discard) === 'boolean' && discard) {
            promise = this.apiManager.invokeApi('phone.discardGroupCall', {
                call: groupCallInput
            });
        }
        else if (typeof (discard) === 'number') {
            promise = this.apiManager.invokeApi('phone.leaveGroupCall', {
                call: groupCallInput,
                source: discard
            });
        }
        else { // ! this doesn't work anymore
            promise = this.apiManager.invokeApi('phone.joinGroupCall', {
                call: groupCallInput,
                join_as: this.appPeersManager.getInputPeerSelf(),
                muted: true,
                video_stopped: true,
                params: {
                    _: 'dataJSON',
                    data: ''
                }
            });
        }
        return promise.then((updates) => {
            this.apiUpdatesManager.processUpdateMessage(updates);
            // Re-join hygiene: forget this call's participant-fetch state on leave.
            // `nextOffsets[id]` is set to '' once we've paginated participants to the
            // end; if it survives, a later re-join's getGroupCallParticipants sees
            // nextOffset==='' and SKIPS the fetch entirely — so neither our fresh
            // self source nor the peers' sources are re-dispatched. The call popup
            // then renders empty (updateInstance bails while `participant` is unset →
            // no header, no mic button) and no recvonly transceivers get created for
            // peers (no inbound video). Clearing the cursor + the cached map forces a
            // full re-fetch + re-dispatch on the next join. (A full discard already
            // clears `participants` via the groupCallDiscarded update handler.)
            this.nextOffsets.delete(id);
            this.participants.delete(id);
        });
    }
    async joinGroupCall(groupCallId, params, options) {
        // Conference invitees may not have a cached id+access_hash yet — they pass
        // `inputGroupCallSlug` or `inputGroupCallInviteMessage` instead. Honour
        // the override when set; the join response carries the real
        // updateGroupCall(id, access_hash) which the rest of the app picks up.
        const groupCallInput = (options.type === 'main' && options.e2eCallInput) ?
            options.e2eCallInput :
            this.getGroupCallInput(groupCallId);
        let promise;
        if (options.type === 'main') {
            const request = {
                call: groupCallInput,
                join_as: options.joinAsPeerId ?
                    (getPeerId(options.joinAsPeerId) === this.appPeersManager.peerId ?
                        this.appPeersManager.getInputPeerSelf() :
                        this.appPeersManager.getInputPeerById(getPeerId(options.joinAsPeerId))) :
                    this.appPeersManager.getInputPeerSelf(),
                params,
                muted: options.isMuted,
                video_stopped: !options.joinVideo
            };
            // Conference (TdE2E) extras — only set when the caller drove the join
            // through the e2e path. Server distinguishes a conference join by the
            // presence of both fields.
            if (options.e2ePublicKey)
                request.public_key = options.e2ePublicKey;
            if (options.e2eBlock)
                request.block = options.e2eBlock;
            promise = this.apiManager.invokeApi('phone.joinGroupCall', request);
            this.log(`[api] joinGroupCall id=${groupCallId}`, request);
        }
        else {
            const request = {
                call: groupCallInput,
                params
            };
            promise = this.apiManager.invokeApi('phone.joinGroupCallPresentation', request);
            this.log(`[api] joinGroupCallPresentation id=${groupCallId}`, request);
        }
        const updates = await promise;
        this.apiUpdatesManager.processUpdateMessage(updates);
        const update = updates.updates.find((update) => update._ === 'updateGroupCallConnection');
        // Attach the resolved call ref so invitee paths (slug / inviteMessage)
        // can rewrite their placeholder instance.id without a separate lookup.
        // For id-form joins this is the same call we already knew about.
        const groupCallUpdate = updates.updates.find((u) => u._ === 'updateGroupCall');
        if (groupCallUpdate && groupCallUpdate.call._ !== 'groupCallDiscarded') {
            // Keep the id in its native (fetchLong) form — number for small ids,
            // string for large — so it stays === the manager's cache key.
            const extended = update;
            extended.resolvedCallId = groupCallUpdate.call.id;
            extended.resolvedAccessHash = groupCallUpdate.call.access_hash;
        }
        // Re-join hygiene — covers reloads, not just clean leaves. hangUp() resets
        // the participant-pagination cursor on a deliberate leave, but a page
        // reload keeps the SharedWorker (and this manager's nextOffsets) alive
        // while destroying the connection, so hangUp never runs. Reset the cursor
        // for the resolved call id on every main (re)join so the post-join
        // getGroupCallParticipants always does a full fetch + re-dispatch — without
        // it, rejoining after a reload sees nextOffset==='' and skips the fetch,
        // leaving an empty call popup and no inbound video. Only the cursor is
        // cleared here (not the cached participant map) so we don't wipe a
        // participant the join updates may have just added.
        if (options.type === 'main') {
            const resolvedId = (groupCallUpdate && groupCallUpdate.call._ !== 'groupCallDiscarded') ?
                groupCallUpdate.call.id :
                groupCallId;
            this.nextOffsets.delete(resolvedId);
        }
        return update;
    }
    async leaveGroupCallPresentation(groupCallId) {
        const participants = this.getCachedParticipants(groupCallId);
        let previous;
        for (const participant of participants.values()) {
            if (participant?.pFlags?.self) {
                previous = participant;
                break;
            }
        }
        const hadPresentation = !!(previous && 'presentation' in previous);
        if (hadPresentation) {
            const nextParticipant = Object.assign({}, previous);
            delete nextParticipant.presentation;
            this.saveApiParticipant(groupCallId, nextParticipant);
        }
        try {
            const updates = await this.apiManager.invokeApi('phone.leaveGroupCallPresentation', {
                call: this.getGroupCallInput(groupCallId)
            });
            this.apiUpdatesManager.processUpdateMessage(updates);
        }
        catch (err) {
            if (hadPresentation) {
                this.saveApiParticipant(groupCallId, previous);
            }
            throw err;
        }
    }
    async _fetchRtmpState(call, retry = 0, dcId) {
        var _a;
        const full = await this.getGroupCallFull(call.id);
        if (full._ === 'groupCallDiscarded') {
            throw new Error('Group call discarded');
        }
        dcId !== null && dcId !== void 0 ? dcId : (dcId = full.stream_dc_id || (await this.apiManager.getBaseDcId()));
        try {
            const res = await this.apiManager.invokeApi('phone.getGroupCallStreamChannels', { call }, { dcId });
            return {
                channels: res.channels,
                dcId,
                time: Date.now()
            };
        }
        catch (error) {
            assumeType(error);
            if (((_a = error.type) === null || _a === void 0 ? void 0 : _a.indexOf('CALL_MIGRATE')) === 0) {
                const dcId = +error.type.match(/^(CALL_MIGRATE_)(\d+)/)[2];
                return this._fetchRtmpState(call, retry, dcId);
            }
            if (error.type === 'GROUPCALL_INVALID' && retry < 3) {
                // this sometimes happens for some reason. retry
                return this._fetchRtmpState(call, retry + 1);
            }
            throw error;
        }
    }
    fetchRtmpState(call, overwrite) {
        const callId = call.id;
        const cached = this.cachedStreamChannels.get(callId);
        if (cached && !overwrite) {
            return cached;
        }
        const promise = this._fetchRtmpState(call);
        promise.finally(() => {
            setTimeout(() => {
                if (this.cachedStreamChannels.get(callId) === promise) {
                    this.cachedStreamChannels.delete(callId);
                }
            }, 1000);
        });
        this.cachedStreamChannels.set(callId, promise);
        return promise;
    }
    fetchRtmpPart(location, dcId) {
        // return Promise.reject(makeError('TIME_TOO_BIG'));
        return this.apiFileManager.requestFilePart({
            dcId,
            location,
            offset: 0,
            limit: 512 * 1024,
            priority: 32,
            floodMaxTimeout: 0
        }).then((result) => {
            if (!result.bytes.length) {
                return;
            }
            const info = parseVideoStreamInfo(result.bytes);
            return info;
        });
    }
    fetchRtmpUrl(peerId, revoke = false) {
        return this.apiManager.invokeApi('phone.getGroupCallStreamRtmpUrl', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            revoke
        });
    }
    getGroupCallInputFromCall(call) {
        if (call && call._ === 'inputGroupCall') {
            return call;
        }
        if (call && call.id !== undefined) {
            return {
                _: 'inputGroupCall',
                id: call.id,
                access_hash: call.access_hash
            };
        }
        return this.getGroupCallInput(call);
    }
    async startRecording(call, params = {}) {
        const updates = await this.apiManager.invokeApi('phone.toggleGroupCallRecord', {
            start: true,
            call: this.getGroupCallInputFromCall(call),
            video: params.recordVideo,
            video_portrait: params.videoPortrait === undefined ? params.videoHorizontal : params.videoPortrait,
            title: params.title || params.name || undefined
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return updates;
    }
    async stopRecording(call) {
        const updates = await this.apiManager.invokeApi('phone.toggleGroupCallRecord', {
            start: false,
            call: this.getGroupCallInputFromCall(call)
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return updates;
    }
    // Wraps phone.toggleGroupCallSettings — used by the in-call settings popup
    // to flip "Mute new participants" mid-call. Server returns an Updates set
    // that contains an updateGroupCall with the new join_muted flag; pushing it
    // through apiUpdatesManager lets every open UI (this popup, sidebars, etc.)
    // see the change via the existing group_call_update event.
    async toggleGroupCallSettings(id, options) {
        const updates = await this.apiManager.invokeApi('phone.toggleGroupCallSettings', {
            call: this.getGroupCallInput(id),
            join_muted: options.joinMuted,
            reset_invite_hash: options.resetInviteHash,
            messages_enabled: options.messagesEnabled,
            send_paid_messages_stars: options.sendPaidMessagesStars
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return updates;
    }
    // Wraps phone.exportGroupCallInvite. `can_self_unmute` mirrors the listener
    // / speaker distinction tdesktop draws in lng_group_call_share — for now we
    // expose only the speaker variant (canSelfUnmute = true) since the in-call
    // settings popup has no separate listener-link affordance.
    async exportGroupCallInvite(id, canSelfUnmute) {
        const result = await this.apiManager.invokeApiSingle('phone.exportGroupCallInvite', {
            call: this.getGroupCallInput(id),
            can_self_unmute: canSelfUnmute
        });
        return result.link;
    }
}
