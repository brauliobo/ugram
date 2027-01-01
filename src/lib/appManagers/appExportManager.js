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
        this.historyImports = new Map();
        this.takeoutSession = undefined;
        this.takeoutSessionPromise = undefined;
        this.splitRanges = undefined;
        this.splitRangesPromise = undefined;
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
            this.splitRanges = undefined;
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
            return await this.invokeWithTakeout('account.finishTakeoutSession', {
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
    async getChatsByIds(chatIds) {
        const chats = [];
        for(let start = 0; start < chatIds.length; start += 100) {
            const id = chatIds.slice(start, start + 100);
            const result = await this.invokeWithTakeout('messages.getChats', {id});
            this.appChatsManager.saveApiChats(result.chats);
            chats.push(...result.chats);
        }
        return {chats};
    }
    async getLeftChannels(offset) {
      const result = await this.invokeWithTakeout('channels.getLeftChannels', {offset});
      this.appChatsManager.saveApiChats(result.chats);
      return result;
    }

    getSplitRanges({overwrite = false} = {}) {
        if (!overwrite && this.splitRanges) return Promise.resolve(this.splitRanges);
        if (!overwrite && this.splitRangesPromise) return this.splitRangesPromise;
        const promise = this.invokeWithTakeout('messages.getSplitRanges').then((ranges) => {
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
    getSavedContacts() {
        return this.invokeWithTakeout('contacts.getSaved');
    }
    getTakeoutHistory({addOffset = 0, maxId = 0, minId = 0, offsetDate = 0, offsetId = 0, limit = 100, peerId, ownOnly} = {}, options = {}) {
        const peer = this.appPeersManager.getInputPeerById(peerId);
        const page = {add_offset: addOffset, hash: 0, limit, max_id: maxId, min_id: minId, offset_id: offsetId, peer};
        const request = ownOnly ? this.invokeWithTakeout('messages.search', {
            ...page,
            from_id: {_: 'inputPeerSelf'},
            filter: {_: 'inputMessagesFilterEmpty'},
            q: '',
            min_date: 0,
            max_date: offsetDate
        }, options) : this.invokeWithTakeout('messages.getHistory', {
            ...page,
            offset_date: offsetDate
        }, options);
        return request.then((result) => {
            if (result?.chats || result?.users) this.appPeersManager.saveApiPeers(result);
            if (Array.isArray(result?.messages)) this.appMessagesManager.saveMessages(result.messages);
            return result;
        });
    }
    cancelImport(taskId) {
        const task = this.historyImports.get(taskId);
        if(task) {
            task.cancelled = true;
            task.upload?.cancel();
        }
    }
    async importChat({taskId, peerId, transcript, attachments}) {
        if(attachments.some((file) => !file.size)) throw new Error('Empty attachment');
        const task = {cancelled: false};
        this.historyImports.set(taskId, task);
        const total = attachments.reduce((size, file) => size + file.size, transcript.size);
        let uploaded = 0;
        const upload = async(file) => {
            task.upload = this.apiFileManager.upload({file, fileName: file.name});
            task.upload.addNotifyListener(({done}) => {
                this.rootScope.dispatchEvent('history_import_progress', {taskId, done: uploaded + done, total});
            });
            const result = await task.upload;
            task.upload = undefined;
            uploaded += file.size;
            return result;
        };
        try {
            const file = await upload(transcript);
            if(task.cancelled) return;
            if(peerId.isAnyChat() && !this.appChatsManager.isChannel(peerId.toChatId())) {
                peerId = (await this.appChatsManager.migrateChat(peerId.toChatId())).toPeerId(true);
            }
            if(task.cancelled) return;
            const {id: importId} = await this.initHistoryImport({peerId, file, mediaCount: attachments.length});
            for(const attachment of attachments) {
                if(task.cancelled) return;
                const input = await upload(attachment);
                if(task.cancelled) return;
                const mimeType = attachment.type;
                const media = mimeType === 'image/jpeg' ? {_: 'inputMediaUploadedPhoto', file: input} : {
                    _: 'inputMediaUploadedDocument',
                    file: input,
                    mime_type: mimeType || 'application/octet-stream',
                    attributes: [{_: 'documentAttributeFilename', file_name: attachment.name}]
                };
                await this.uploadImportedMedia({peerId, importId, fileName: attachment.name, media});
            }
            if(task.cancelled) return;
            return await this.startHistoryImport({peerId, importId});
        } finally {
            this.historyImports.delete(taskId);
        }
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
