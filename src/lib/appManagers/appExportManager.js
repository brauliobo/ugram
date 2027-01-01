import {AppManager} from '@appManagers/manager';
import backend from '@backend';

const TAKEOUT_FLAGS = {
    contacts: 1,
    files: 32,
    messageChannels: 16,
    messageChats: 4,
    messageMegagroups: 8,
    messageUsers: 2
};

export class AppExportManager extends AppManager {
    after() {
        this.takeoutSession = undefined;
        this.takeoutSessionPromise = undefined;
        this.splitRanges = undefined;
        this.splitRangesPromise = undefined;
    }
    getTakeoutSession() {
        return this.takeoutSession;
    }
    initTakeoutSession({contacts = false, files = false, fileMaxSize, messageChannels = false, messageChats = false, messageMegagroups = false, messageUsers = false} = {}) {
        if (this.takeoutSession) return Promise.resolve(this.takeoutSession);
        if (this.takeoutSessionPromise) return this.takeoutSessionPromise;
        if (files && fileMaxSize === undefined) {
            return Promise.reject(new Error('FILE_MAX_SIZE_REQUIRED'));
        }
        const flags = (contacts ? TAKEOUT_FLAGS.contacts : 0) |
            (files ? TAKEOUT_FLAGS.files : 0) |
            (messageChannels ? TAKEOUT_FLAGS.messageChannels : 0) |
            (messageChats ? TAKEOUT_FLAGS.messageChats : 0) |
            (messageMegagroups ? TAKEOUT_FLAGS.messageMegagroups : 0) |
            (messageUsers ? TAKEOUT_FLAGS.messageUsers : 0);
        const promise = this.apiManager.invokeApi('account.initTakeoutSession', {
            contacts: contacts || undefined,
            file_max_size: files ? fileMaxSize : undefined,
            files: files || undefined,
            flags,
            message_channels: messageChannels || undefined,
            message_chats: messageChats || undefined,
            message_megagroups: messageMegagroups || undefined,
            message_users: messageUsers || undefined
        }).then((session) => {
            this.takeoutSession = session;
            this.rootScope.dispatchEvent('takeout_session_update', session);
            return session;
        }).finally(() => {
            if (this.takeoutSessionPromise === promise) {
                this.takeoutSessionPromise = undefined;
            }
        });
        this.takeoutSessionPromise = promise;
        return promise;
    }
    async finishTakeoutSession(success = false) {
        const session = this.takeoutSession;
        if (!session) return undefined;
        try {
            return await this.apiManager.invokeApi('account.finishTakeoutSession', {
                flags: success ? 1 : 0,
                success: success || undefined
            });
        }
        finally {
            if (this.takeoutSession === session) {
                this.takeoutSession = undefined;
                this.rootScope.dispatchEvent('takeout_session_update', undefined);
            }
        }
    }
    getSplitRanges({overwrite = false} = {}) {
        if (!overwrite && this.splitRanges) return Promise.resolve(this.splitRanges);
        if (!overwrite && this.splitRangesPromise) return this.splitRangesPromise;
        const promise = this.apiManager.invokeApi('messages.getSplitRanges').then((ranges) => {
            const valid = ranges.filter(({min_id, max_id}) => min_id <= max_id);
            this.splitRanges = valid.length ? valid : [backend.model.message.createRange(1, 2147483647)];
            return this.splitRanges;
        }).finally(() => {
            if (this.splitRangesPromise === promise) {
                this.splitRangesPromise = undefined;
            }
        });
        this.splitRangesPromise = promise;
        return promise;
    }
    invokeWithTakeout(method, params = {}, options = {}) {
        const session = this.takeoutSession;
        if (!session?.id) return Promise.reject(new Error('TAKEOUT_NOT_INITIALIZED'));
        return this.apiManager.invokeApi('invokeWithTakeout', {
            query: (serializer) => serializer.storeMethod(method, params),
            takeout_id: session.id
        }, options);
    }
    getTakeoutHistory({addOffset = 0, maxId = 0, minId = 0, offsetDate = 0, offsetId = 0, limit = 100, peerId} = {}, options = {}) {
        const peer = this.appPeersManager.getInputPeerById(peerId);
        return this.invokeWithTakeout('messages.getHistory', {
            add_offset: addOffset,
            hash: 0,
            limit,
            max_id: maxId,
            min_id: minId,
            offset_date: offsetDate,
            offset_id: offsetId,
            peer
        }, options).then((result) => {
            if (result?.chats || result?.users) this.appPeersManager.saveApiPeers(result);
            if (Array.isArray(result?.messages)) this.appMessagesManager.saveMessages(result.messages);
            return result;
        });
    }
    getTakeoutFile({limit = 1024 * 1024, offset = 0} = {}, options = {}) {
        return this.invokeWithTakeout('upload.getFile', {
            limit,
            location: {_: 'inputTakeoutFileLocation'},
            offset
        }, options);
    }
    async getTakeoutHistoryPages({limit = 100, maxPages = 10000, ...options} = {}, apiOptions = {}) {
        const pages = [];
        let offsetId = options.offsetId || 0;
        for (let page = 0; page < maxPages; ++page) {
            const result = await this.getTakeoutHistory({...options, limit, offsetId}, apiOptions);
            pages.push(result);
            const messages = result?.messages || [];
            if (messages.length < limit) break;
            const nextOffsetId = messages.reduce((minimum, message) => Math.min(minimum, message.id), Number.MAX_SAFE_INTEGER);
            if (!Number.isSafeInteger(nextOffsetId) || nextOffsetId <= 0 || (offsetId && nextOffsetId >= offsetId)) break;
            offsetId = nextOffsetId;
        }
        return pages;
    }
    async collectTakeoutHistory(options = {}, apiOptions = {}) {
        const pages = await this.getTakeoutHistoryPages(options, apiOptions);
        const messages = [];
        const seen = new Set();
        for (const page of pages) {
            for (const message of page?.messages || []) {
                if (seen.has(message.id)) continue;
                seen.add(message.id);
                messages.push(message);
            }
        }
        return {messages, pages};
    }
    checkHistoryImport(importHead) {
        return this.apiManager.invokeApiSingle('messages.checkHistoryImport', {import_head: importHead});
    }
    checkHistoryImportPeer(peerId) {
        return this.apiManager.invokeApiSingle('messages.checkHistoryImportPeer', {
            peer: this.appPeersManager.getInputPeerById(peerId)
        });
    }
    initHistoryImport({peerId, file, mediaCount = 0}) {
        return this.apiManager.invokeApiSingle('messages.initHistoryImport', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            file,
            media_count: mediaCount
        });
    }
    uploadImportedMedia({peerId, importId, fileName, media}) {
        return this.apiManager.invokeApiSingle('messages.uploadImportedMedia', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            import_id: importId,
            file_name: fileName,
            media
        });
    }
    startHistoryImport({peerId, importId}) {
        return this.apiManager.invokeApiSingle('messages.startHistoryImport', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            import_id: importId
        });
    }
}

export default AppExportManager;
