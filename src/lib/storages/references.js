import bytesToHex from '@helpers/bytes/bytesToHex';
import deepEqual from '@helpers/object/deepEqual';
import { AppManager } from '@appManagers/manager';
import makeError from '@helpers/makeError';
// type ReferenceBytes = Uint8Array;
export class ReferencesStorage extends AppManager {
    constructor() {
        super();
        this.contexts = new Map();
        // private references: Map<ReferenceBytes, number[]> = new Map();
        this.links = {};
        this.name = 'REFS';
        this.logIgnoreDebugReset = true;
    }
    // constructor() {
    //   super();
    // apiManager.addTaskListener('refreshReference', (task: RefreshReferenceTask) => {
    //   const originalPayload = task.payload;
    //   assumeType<RefreshReferenceTaskResponse>(task);
    //   task.originalPayload = originalPayload;
    //   this.refreshReference(originalPayload).then((bytes) => {
    //     task.payload = bytes;
    //   }, (err) => {
    //     task.error = err;
    //   }).then(() => apiManager.postMessage(task));
    // });
    // }
    saveContext(reference, context, contexts) {
        // if(!context) {
        //   debugger;
        // }
        [contexts, reference] = this.getContexts(reference);
        if (!contexts) {
            contexts = new Set();
            this.contexts.set(reference, contexts);
        }
        this.links[bytesToHex(reference)] = reference;
        for (const _context of contexts) {
            if (deepEqual(_context, context)) {
                return;
            }
        }
        contexts.add(context);
    }
    getReferenceByLink(reference) {
        return this.links[bytesToHex(reference)];
    }
    getContexts(reference) {
        const contexts = this.contexts.get(reference) || (reference = this.getReferenceByLink(reference) || reference,
            this.contexts.get(reference));
        return [contexts, reference];
    }
    getContext(reference) {
        const contexts = this.getContexts(reference);
        return contexts[0] ? [contexts[0].values().next().value, contexts[1]] : undefined;
    }
    deleteContext(reference, context, contexts) {
        [contexts, reference] = this.getContexts(reference);
        if (contexts) {
            for (const _context of contexts) {
                if (deepEqual(_context, context)) {
                    contexts.delete(_context);
                    if (!contexts.size) {
                        this.contexts.delete(reference);
                        this.apiFileManager.cancelDownloadByReference(reference);
                        delete this.links[bytesToHex(reference)];
                    }
                    return true;
                }
            }
        }
        return false;
    }
    getRefreshPromise(context) {
        switch (context === null || context === void 0 ? void 0 : context.type) {
            case 'message': {
                // const message = copy(this.appMessagesManager.getMessageByPeer(context.peerId, context.messageId));
                return this.appMessagesManager.reloadMessage(context.peerId, context.messageId, true);
                // .then((_message) => {
                //   this.log('FILE_REFERENCE_EXPIRED: got message', context, message, _message);
                // });
            }
            case 'emojiesSounds':
                return this.refreshEmojiesSoundsPromise || this.appStickersManager.getAnimatedEmojiSounds(true).then(() => {
                    this.refreshEmojiesSoundsPromise = undefined;
                });
            case 'userFull':
                return this.appProfileManager.getProfile(context.userId, true);
            case 'customEmoji':
                return this.appEmojiManager.getCustomEmojiDocuments([context.docId]);
            case 'attachMenuBotIcon':
                return this.appAttachMenuBotsManager.getAttachMenuBot(context.botId, true);
            case 'wallPaper':
                return this.appThemesManager.getWallPaperById(context.wallPaperId);
            case 'storyItem':
                return this.appStoriesManager.getStoryById(context.peerId, context.storyId, true);
            case 'premiumPromo':
                return this.appPaymentsManager.getPremiumPromo(true);
            case 'webPage':
                return this.appWebPagesManager.getWebPage(context.url);
            case 'botApp':
                return this.appAttachMenuBotsManager.getBotApp(context.botId, context.appName);
            case 'chatInvite':
                return this.appChatInvitesManager.checkChatInvite(context.hash);
            case 'effects':
                return this.appReactionsManager.getAvailableEffects(true);
            case 'savedGifs':
                return this.appGifsManager.getGifs(true);
            case 'recentStickers':
                return this.appStickersManager.getRecentStickers(true);
            case 'favedStickers':
                return this.appStickersManager.getFavedStickers(true);
            case 'stickerSet':
                return this.appStickersManager.getStickerSet(context.input, { overwrite: true });
            case 'availableEffects':
                return this.appReactionsManager.getAvailableEffects(true);
            case 'stickerSearch':
                return this.appStickersManager.getStickersByEmoticon({
                    emoticon: context.emoticon,
                    includeServerStickers: true,
                    includeOurStickers: false
                });
            case 'savedMusic':
                return this.appUsersManager.getSavedMusicByID(context.userId, [this.appDocsManager.getDoc(context.docId)]);
            default: {
                this.log.warn('not implemented context', context);
                throw makeError('NO_CONTEXT');
            }
        }
    }
    refreshReference(reference, context) {
        const log = this.log.bindPrefix('refreshReference');
        log('start', reference.slice(), context);
        if (!context) {
            const c = this.getContext(reference);
            if (!c) {
                log('got no context for reference', reference.slice());
                return Promise.reject(makeError('NO_CONTEXT'));
            }
            [context, reference] = c;
        }
        const hex = bytesToHex(reference);
        let promise;
        try {
            promise = this.getRefreshPromise(context);
            if (!(promise instanceof Promise)) {
                promise = Promise.resolve(promise);
            }
        }
        catch (err) {
            promise = Promise.reject(err);
        }
        log('refreshing reference', hex);
        const onFinish = () => {
            const newHex = bytesToHex(reference);
            log('refreshed, reference before', hex, 'after', newHex);
            if (hex !== newHex) {
                return reference;
            }
            this.deleteContext(reference, context);
            const newContext = this.getContext(reference);
            if (newContext) {
                return this.refreshReference(reference, newContext[0]);
            }
            log.error('no new context, reference before', hex, 'after', newHex, context);
            throw makeError('NO_NEW_CONTEXT');
        };
        return promise.then(onFinish, (err) => {
            log.error('error', err);
            return onFinish();
        });
    }
}
