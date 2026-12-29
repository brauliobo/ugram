/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import tsNow from '@helpers/tsNow';
import assumeType from '@helpers/assumeType';
import { AppManager } from '@appManagers/manager';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import isEphemeralMessageId from '@appManagers/utils/messageId/isEphemeralMessageId';
import draftsAreEqual from '@appManagers/utils/drafts/draftsAreEqual';
import isObject from '@helpers/object/isObject';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {isTransportOffline} from '@/ugram/storage/offlineOutbox';
export class AppDraftsManager extends AppManager {
    constructor() {
        super(...arguments);
        this.getAllDraftsResolved = false;
        this.unsyncedLocalDraftDates = new Map();
        this.clear = (init) => {
            if(!init) {
                this.getAllDraftPromise = undefined;
                this.getAllDraftsResolved = false;
            }
            this.drafts = {};
        };
    }
    getPendingLocalDraftDate(peerId, threadKey) {
        const key = this.getKey(peerId, threadKey);
        const memDate = this.unsyncedLocalDraftDates.get(key) || 0;
        const outboxOp = this.appMessagesManager?.offlineOutbox?.findByCoalesceKey?.(`draft:${peerId}:${threadKey || 0}`);
        const outboxDate = outboxOp?.payload?.draftDate || 0;
        return Math.max(memDate, outboxDate);
    }
    after() {
        this.clear(true);
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateDraftMessage: (update) => {
                var _a, _b;
                const peerId = this.appPeersManager.getPeerId(update.peer);
                const isNotMe = peerId !== this.rootScope.myId;
                const { draft, threadId } = update;
                let monoforumThreadId;
                if (isNotMe && update.saved_peer_id && draft._ === 'draftMessage') {
                    monoforumThreadId = this.appPeersManager.getPeerId(update.saved_peer_id);
                    if (((_a = draft.reply_to) === null || _a === void 0 ? void 0 : _a._) === 'inputReplyToMessage' || ((_b = draft.reply_to) === null || _b === void 0 ? void 0 : _b._) === 'inputReplyToMonoForum') {
                        draft.reply_to.monoforum_peer_id = monoforumThreadId;
                    }
                    else if (!draft.reply_to) {
                        draft.reply_to = {
                            _: 'inputReplyToMonoForum',
                            monoforum_peer_id: this.appPeersManager.getInputPeerById(monoforumThreadId)
                        };
                    }
                }
                const resolvedThreadId = threadId || update.top_msg_id;
                const threadKey = monoforumThreadId || resolvedThreadId;
                const pendingLocalDate = this.getPendingLocalDraftDate(peerId, threadKey);
                const incomingDate = draft?._ === 'draftMessage' ? (draft.date || 0) : 0;
                if(pendingLocalDate > 0 && pendingLocalDate >= incomingDate) {
                    return;
                }
                if(incomingDate > pendingLocalDate) {
                    this.unsyncedLocalDraftDates.delete(this.getKey(peerId, threadKey));
                }
                this.saveDraft({
                    peerId,
                    threadId: resolvedThreadId,
                    monoforumThreadId,
                    draft,
                    notify: true
                });
            }
        });
        /* return  */ this.appStateManager.storage.get('drafts').then((drafts) => {
            this.drafts = drafts || {};
        });
    }
    getKey(peerId, threadId) {
        return '' + peerId + (threadId ? '_' + threadId : '');
    }
    getDraft(peerId, threadId) {
        return this.drafts[this.getKey(peerId, threadId)];
    }
    // private generateDialog(peerId: PeerId) {
    //   const dialog = this.dialogsStorage.generateDialog(peerId);
    //   dialog.draft = this.drafts[peerId];
    //   this.dialogsStorage.saveDialog(dialog);
    //   this.appMessagesManager.newDialogsToHandle[peerId] = dialog;
    //   this.appMessagesManager.scheduleHandleNewDialogs();
    // }
    addMissedDialogsOrVoid() {
        if (this.getAllDraftsResolved)
            return;
        return this.addMissedDialogs();
    }
    addMissedDialogs() {
        return this.getAllDrafts().then(() => {
            var _a;
            this.getAllDraftsResolved = true;
            // MTProtoMessagePort.getInstance<false>().invoke('log', {m: '[my-debug] drafts', drafts: this.drafts})
            for (const key in this.drafts) {
                if (key.indexOf('_') !== -1) { // exclude threads
                    const peerId = ((_a = key.split('_')[0]) === null || _a === void 0 ? void 0 : _a.toPeerId()) || 0;
                    this.monoforumDialogsStorage.checkPreloadedDraft(peerId, this.drafts[key]);
                    continue;
                }
                const peerId = key.toPeerId();
                const dialog = this.appMessagesManager.getDialogOnly(peerId);
                if (!dialog) {
                    this.appMessagesManager.reloadConversation(peerId);
                    // this.generateDialog(peerId);
                }
            }
        });
    }
    getAllDrafts() {
        var _a;
        return (_a = this.getAllDraftPromise) !== null && _a !== void 0 ? _a : (this.getAllDraftPromise = this.apiManager.invokeApi('messages.getAllDrafts')
            .then((updates) => {
            const p = this.apiUpdatesManager.updatesState.syncLoading || Promise.resolve();
            return p.then(() => {
                this.apiUpdatesManager.processUpdateMessage(updates);
            });
        }));
    }
    saveDraft({ peerId, threadId, monoforumThreadId, draft: apiDraft, notify, force }) {
        const draft = this.processApiDraft(apiDraft, peerId);
        const key = this.getKey(peerId, monoforumThreadId || threadId);
        if (draft) {
            this.drafts[key] = draft;
        }
        else {
            delete this.drafts[key];
        }
        this.appStateManager.storage.set({
            drafts: this.drafts
        });
        if (notify) {
            // console.warn(dT(), 'save draft', peerId, apiDraft, options)
            this.rootScope.dispatchEvent('draft_updated', {
                peerId,
                threadId,
                monoforumThreadId,
                draft,
                force
            });
        }
        return draft;
    }
    isEmptyDraft(draft) {
        if ((draft === null || draft === void 0 ? void 0 : draft._) !== 'draftMessage') {
            return true;
        }
        if (draft.reply_to !== undefined && draft.reply_to.reply_to_msg_id > 0) {
            return false;
        }
        if (!draft.message.length) {
            return true;
        }
        return false;
    }
    processApiDraft(draft, peerId) {
        if ((draft === null || draft === void 0 ? void 0 : draft._) !== 'draftMessage') {
            return undefined;
        }
        const replyTo = draft.reply_to;
        if (replyTo === null || replyTo === void 0 ? void 0 : replyTo.reply_to_msg_id) {
            const channelId = this.appPeersManager.isChannel(peerId) ? peerId.toChatId() : undefined;
            replyTo.reply_to_msg_id = this.appMessagesIdsManager.generateMessageId(replyTo.reply_to_msg_id, channelId);
            replyTo.top_msg_id && (replyTo.top_msg_id = this.appMessagesIdsManager.generateMessageId(replyTo.top_msg_id, channelId));
            replyTo.reply_to_peer_id && (replyTo.reply_to_peer_id = this.appPeersManager.getPeerId(replyTo.reply_to_peer_id));
            replyTo.monoforum_peer_id && (replyTo.monoforum_peer_id = this.appPeersManager.getPeerId(replyTo.monoforum_peer_id));
        }
        return draft;
    }
    syncDraft({ peerId, threadId, monoforumThreadId, localDraft, saveOnServer = true, force = false }) {
        var _a, _b, _c;
        // console.warn(dT(), 'sync draft', peerID)
        const serverDraft = this.getDraft(peerId, monoforumThreadId || threadId);
        if (draftsAreEqual(serverDraft, localDraft)) {
            // console.warn(dT(), 'equal drafts', localDraft, serverDraft)
            return true;
        }
        // console.warn(dT(), 'changed draft', localDraft, serverDraft)
        const params = {
            peer: this.appPeersManager.getInputPeerById(peerId),
            message: ''
        };
        let draftObj;
        if (this.isEmptyDraft(localDraft)) {
            draftObj = { _: 'draftMessageEmpty' };
            let monoforumPeerId = monoforumThreadId;
            if (!monoforumPeerId && (this.appPeersManager.isMonoforum(peerId) && (((_a = serverDraft === null || serverDraft === void 0 ? void 0 : serverDraft.reply_to) === null || _a === void 0 ? void 0 : _a._) === 'inputReplyToMessage' || ((_b = serverDraft === null || serverDraft === void 0 ? void 0 : serverDraft.reply_to) === null || _b === void 0 ? void 0 : _b._) === 'inputReplyToMonoForum')))
                monoforumPeerId = getPeerId(serverDraft.reply_to.monoforum_peer_id);
            if (monoforumPeerId)
                params.reply_to = {
                    _: 'inputReplyToMonoForum',
                    monoforum_peer_id: this.appPeersManager.getInputPeerById(monoforumPeerId)
                };
        }
        else {
            assumeType(localDraft);
            const message = localDraft.message;
            const entities = localDraft.entities;
            const replyTo = localDraft.reply_to;
            const isEphemeralReply = replyTo && (!Number.isInteger(replyTo.reply_to_msg_id) ||
                isEphemeralMessageId(replyTo.reply_to_msg_id) ||
                this.appMessagesManager.isEphemeralMessage(this.appMessagesManager.getMessageByPeer(peerId, replyTo.reply_to_msg_id)));
            if (replyTo && !isEphemeralReply) {
                params.reply_to = {
                    _: 'inputReplyToMessage',
                    reply_to_msg_id: getServerMessageId(replyTo.reply_to_msg_id),
                    poll_option: replyTo.poll_option
                };
                if (replyTo.reply_to_peer_id && !isObject(replyTo.reply_to_peer_id)) {
                    params.reply_to.reply_to_peer_id = this.appPeersManager.getInputPeerById(replyTo.reply_to_peer_id);
                }
                if (replyTo.monoforum_peer_id && !isObject(replyTo.monoforum_peer_id)) {
                    params.reply_to.monoforum_peer_id = this.appPeersManager.getInputPeerById(replyTo.monoforum_peer_id);
                }
            }
            else if (monoforumThreadId) {
                params.reply_to = {
                    _: 'inputReplyToMonoForum',
                    monoforum_peer_id: this.appPeersManager.getInputPeerById(monoforumThreadId)
                };
            }
            if (entities === null || entities === void 0 ? void 0 : entities.length) {
                params.entities = this.appMessagesManager.getInputEntities(entities);
            }
            if (localDraft.pFlags.no_webpage) {
                params.no_webpage = localDraft.pFlags.no_webpage;
            }
            if (localDraft.pFlags.invert_media) {
                params.invert_media = localDraft.pFlags.invert_media;
            }
            if (localDraft.media) {
                params.media = localDraft.media;
            }
            params.message = message;
        }
        if (threadId) {
            const inputReplyTo = (_c = params.reply_to) !== null && _c !== void 0 ? _c : (params.reply_to = { _: 'inputReplyToMessage' });
            if (!inputReplyTo.reply_to_msg_id) {
                inputReplyTo.reply_to_msg_id = getServerMessageId(threadId);
            }
            else {
                inputReplyTo.top_msg_id = getServerMessageId(threadId);
            }
        }
        const saveLocalDraft = draftObj || localDraft;
        saveLocalDraft.date = tsNow(true) + this.timeManager.getServerTimeOffset();
        this.saveDraft({
            peerId,
            threadId,
            monoforumThreadId,
            draft: saveLocalDraft,
            notify: true,
            force
        });
        if(saveOnServer) {
            if(isTransportOffline(this.apiManager, this.rootScope)) {
                const threadKey = monoforumThreadId || threadId || 0;
                const draftKey = this.getKey(peerId, monoforumThreadId || threadId);
                this.unsyncedLocalDraftDates.set(draftKey, saveLocalDraft.date);
                const outbox = this.appMessagesManager?.getOfflineOutbox?.();
                if(outbox) {
                    return outbox.enqueue({
                        kind: 'sync_draft',
                        coalesceKey: `draft:${peerId}:${threadKey}`,
                        peerId,
                        threadId: threadId || undefined,
                        payload: {
                            peerId,
                            threadId: threadId || undefined,
                            monoforumThreadId: monoforumThreadId || undefined,
                            draftDate: saveLocalDraft.date,
                            params
                        }
                    }).then(() => true);
                }
                return true;
            }
            const promise = this.apiManager.invokeApi('messages.saveDraft', params);
            const dialog = this.dialogsStorage.getDialogOnly(peerId); // * create or delete dialog when draft changes
            if(!dialog || !getServerMessageId(dialog.top_message)) {
                return promise.then(() => {
                    return this.appMessagesManager.reloadConversation(peerId);
                });
            }
            return promise;
        }
        return true;
    }
    async replayOfflineSyncDraft(item) {
        const {peerId, threadId, monoforumThreadId, draftDate, params} = item.payload;
        const replayParams = Object.assign({}, params, {
            peer: this.appPeersManager.getInputPeerById(peerId)
        });
        await this.apiManager.invokeApi('messages.saveDraft', replayParams);
        const draftKey = this.getKey(peerId, monoforumThreadId || threadId);
        const storedDate = this.unsyncedLocalDraftDates.get(draftKey) || 0;
        if(storedDate <= (draftDate || 0)) {
            this.unsyncedLocalDraftDates.delete(draftKey);
        }
        const dialog = this.dialogsStorage?.getDialogOnly?.(peerId);
        if(!dialog || !getServerMessageId(dialog.top_message)) {
            await this.appMessagesManager.reloadConversation(peerId);
        }
    }
    clearAllDrafts() {
        return this.apiManager.invokeApi('messages.clearAllDrafts').then((bool) => {
            if (!bool) {
                return;
            }
            for (const combined in this.drafts) {
                const [peerId, strThreadId] = combined.split('_');
                const threadId = strThreadId ? +strThreadId : undefined;
                this.rootScope.dispatchEvent('draft_updated', Object.assign(Object.assign({ peerId: peerId.toPeerId() }, (this.appPeersManager.isMonoforum(peerId.toPeerId()) ?
                    { threadId } :
                    { monoforumThreadId: threadId })), { draft: undefined }));
            }
        });
    }
    clearDraft({ peerId, threadId, monoforumThreadId }) {
        const emptyDraft = {
            _: 'draftMessageEmpty'
        };
        if (threadId) {
            this.syncDraft({ peerId, threadId, monoforumThreadId, localDraft: emptyDraft, saveOnServer: false, force: true });
        }
        else {
            this.saveDraft({
                peerId,
                threadId,
                monoforumThreadId,
                draft: emptyDraft,
                notify: true,
                force: true
            });
        }
    }
    setDraft(peerId, threadId, message, entities) {
        const draft = {
            _: 'draftMessage',
            date: tsNow(true),
            message,
            pFlags: {},
            entities
        };
        if (threadId) {
            this.syncDraft({ peerId, threadId, localDraft: draft, saveOnServer: false, force: true });
        }
        else {
            this.saveDraft({
                peerId,
                threadId,
                draft,
                notify: true,
                force: true
            });
        }
    }
}
