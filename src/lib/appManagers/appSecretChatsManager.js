import {nextRandomUint, randomLong} from '@helpers/random';
import {AppManager} from '@appManagers/manager';

const SECRET_CHAT_STATE_KEY = 'secretChatTransport';
export const SECRET_CRYPTO_UNAVAILABLE = 'SECRET_CRYPTO_UNAVAILABLE';
const ENCRYPTED_CHAT_CONSTRUCTORS = new Set([
    'encryptedChat',
    'encryptedChatWaiting',
    'encryptedChatRequested',
    'encryptedChatDiscarded',
    'encryptedChatEmpty'
]);
const ENCRYPTED_FILE_CONSTRUCTORS = new Set([
    'inputEncryptedFile',
    'inputEncryptedFileUploaded',
    'inputEncryptedFileBigUploaded',
    'inputEncryptedFileEmpty'
]);

function createSecretCryptoUnavailableError() {
    const error = new Error(SECRET_CRYPTO_UNAVAILABLE);
    error.type = SECRET_CRYPTO_UNAVAILABLE;
    return error;
}

/*
 * Transport boundary only: callers provide protocol-valid encrypted bytes and
 * files. DH/PFS, payload encryption/decryption and raw-key persistence belong
 * to a separate crypto/key-storage owner and are intentionally not inferred.
 */
export class AppSecretChatsManager extends AppManager {
    constructor() {
        super();
        this.secretChats = new Map();
        this.queueState = {
            requestedMaxQts: 0,
            acknowledgedMaxQts: 0,
            lastResultCount: 0,
            lastError: undefined
        };
        this.receivedQueuePromise = undefined;
    }

    async after() {
        const state = await this.appStateManager.getState();
        const saved = state[SECRET_CHAT_STATE_KEY];
        if (!saved) {
            return;
        }
        this.queueState = Object.assign({}, this.queueState, saved.queue);
        for (const chat of saved.chats || []) {
            this.saveSecretChatMetadata(chat, false);
        }
    }

    getTransportCapabilities() {
        return {
            transport: 'available',
            payloads: 'caller-encrypted',
            crypto: 'external',
            keyStorage: 'external',
            interoperable: false
        };
    }

    getInputEncryptedChat(peer) {
        if (peer?._ === 'inputEncryptedChat') {
            return peer;
        }
        const id = peer?.chatId ?? peer?.chat_id ?? peer?.id ?? peer;
        const saved = this.secretChats.get(String(id));
        const accessHash = peer?.accessHash ?? peer?.access_hash ?? saved?.access_hash;
        if (accessHash === undefined) {
            throw new Error('SECRET_CHAT_ACCESS_HASH_REQUIRED');
        }
        return {
            _: 'inputEncryptedChat',
            chat_id: peer?.chatId ?? peer?.chat_id ?? saved?.id ?? id,
            access_hash: accessHash
        };
    }

    getSecretChatState(chatId) {
        const state = this.secretChats.get(String(chatId));
        return state && Object.assign({}, state);
    }

    saveSecretChatMetadata(chat, persist = true) {
        if (!chat || !ENCRYPTED_CHAT_CONSTRUCTORS.has(chat._) || chat.id === undefined) {
            return;
        }
        // Keep routing metadata only. Never copy g_a_or_b or any raw key into state.
        const metadata = {
            _: chat._,
            id: chat.id,
            access_hash: chat.access_hash,
            date: chat.date,
            admin_id: chat.admin_id,
            participant_id: chat.participant_id,
            key_fingerprint: chat.key_fingerprint,
            pFlags: chat.pFlags
        };
        this.secretChats.set(String(chat.id), metadata);
        if (persist) {
            void this.persistTransportState();
        }
        this.rootScope?.dispatchEvent('encrypted_chat_update', metadata);
        return metadata;
    }

    async persistTransportState() {
        const state = {
            chats: [...this.secretChats.values()],
            queue: {
                requestedMaxQts: this.queueState.requestedMaxQts,
                acknowledgedMaxQts: this.queueState.acknowledgedMaxQts,
                lastResultCount: this.queueState.lastResultCount
            }
        };
        return this.appStateManager.pushToState(SECRET_CHAT_STATE_KEY, state);
    }

    requireBytes(value, name) {
        if (!(value instanceof Uint8Array)) {
            throw new Error(`${name}_MUST_BE_ENCRYPTED_BYTES`);
        }
        return value;
    }

    requireSecretBytes(value, name) {
        if (value === undefined || value === null) {
            throw createSecretCryptoUnavailableError();
        }
        return this.requireBytes(value, name);
    }

    requireKeyFingerprint(value) {
        if (value === undefined || value === null) {
            throw createSecretCryptoUnavailableError();
        }
        return value;
    }

    requireEncryptedFile(file) {
        if (!file || !ENCRYPTED_FILE_CONSTRUCTORS.has(file._)) {
            throw new Error('INPUT_ENCRYPTED_FILE_REQUIRED');
        }
        return file;
    }

    rememberEncryptedChatResult(result) {
        this.saveSecretChatMetadata(result);
        return result;
    }

    async requestEncryption({userId, randomId = nextRandomUint(32), gA} = {}) {
        return this.apiManager.invokeApi('messages.requestEncryption', {
            user_id: this.appUsersManager.getUserInput(userId),
            random_id: randomId,
            g_a: this.requireSecretBytes(gA, 'gA')
        }).then((result) => this.rememberEncryptedChatResult(result));
    }

    async acceptEncryption({peer, gB, keyFingerprint} = {}) {
        return this.apiManager.invokeApi('messages.acceptEncryption', {
            peer: this.getInputEncryptedChat(peer),
            g_b: this.requireSecretBytes(gB, 'gB'),
            key_fingerprint: this.requireKeyFingerprint(keyFingerprint)
        }).then((result) => this.rememberEncryptedChatResult(result));
    }

    discardEncryption({chatId, deleteHistory = false} = {}) {
        const id = chatId?._ === 'inputEncryptedChat' ? chatId.chat_id : chatId?.chatId ?? chatId?.chat_id ?? chatId;
        return this.apiManager.invokeApi('messages.discardEncryption', {
            flags: deleteHistory ? 1 : 0,
            delete_history: deleteHistory || undefined,
            chat_id: id
        });
    }

    readEncryptedHistory({peer, maxDate} = {}) {
        return this.apiManager.invokeApi('messages.readEncryptedHistory', {
            peer: this.getInputEncryptedChat(peer),
            max_date: maxDate
        });
    }

    receivedQueue({maxQts} = {}) {
        const previous = this.receivedQueuePromise || Promise.resolve();
        this.queueState.requestedMaxQts = maxQts;
        this.queueState.lastError = undefined;
        const promise = previous.catch(() => undefined).then(() => {
            return this.apiManager.invokeApi('messages.receivedQueue', {
                max_qts: maxQts
            });
        }).then((result) => {
            this.queueState.acknowledgedMaxQts = maxQts;
            this.queueState.lastResultCount = result?.length || 0;
            void this.persistTransportState();
            return result;
        }, (error) => {
            this.queueState.lastError = error?.type || error?.message || String(error);
            throw error;
        });
        this.receivedQueuePromise = promise.finally(() => {
            if (this.receivedQueuePromise === promise) {
                this.receivedQueuePromise = undefined;
            }
        });
        return promise;
    }

    getEncryptedQueueState() {
        return Object.assign({}, this.queueState);
    }

    reportEncryptedSpam({peer} = {}) {
        return this.apiManager.invokeApi('messages.reportEncryptedSpam', {
            peer: this.getInputEncryptedChat(peer)
        });
    }

    sendEncrypted({peer, randomId = randomLong(), data, silent = false} = {}) {
        return this.apiManager.invokeApi('messages.sendEncrypted', {
            flags: silent ? 1 : 0,
            silent: silent || undefined,
            peer: this.getInputEncryptedChat(peer),
            random_id: randomId,
            data: this.requireBytes(data, 'data')
        });
    }

    sendEncryptedFile({peer, randomId = randomLong(), data, file, silent = false} = {}) {
        return this.apiManager.invokeApi('messages.sendEncryptedFile', {
            flags: silent ? 1 : 0,
            silent: silent || undefined,
            peer: this.getInputEncryptedChat(peer),
            random_id: randomId,
            data: this.requireBytes(data, 'data'),
            file: this.requireEncryptedFile(file)
        });
    }

    sendEncryptedService({peer, randomId = randomLong(), data} = {}) {
        return this.apiManager.invokeApi('messages.sendEncryptedService', {
            peer: this.getInputEncryptedChat(peer),
            random_id: randomId,
            data: this.requireBytes(data, 'data')
        });
    }

    setEncryptedTyping({peer, typing} = {}) {
        return this.apiManager.invokeApi('messages.setEncryptedTyping', {
            peer: this.getInputEncryptedChat(peer),
            typing: typing ? {_: 'boolTrue'} : {_: 'boolFalse'}
        });
    }

    uploadEncryptedFile({peer, file} = {}) {
        return this.apiManager.invokeApi('messages.uploadEncryptedFile', {
            peer: this.getInputEncryptedChat(peer),
            file: this.requireEncryptedFile(file)
        });
    }
}
