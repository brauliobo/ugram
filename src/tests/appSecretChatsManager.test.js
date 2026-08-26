import {describe, expect, it, vi} from 'vitest';
import {AppSecretChatsManager, SECRET_CRYPTO_UNAVAILABLE} from '@appManagers/appSecretChatsManager';

const encryptedPeer = {
    _: 'inputEncryptedChat',
    chat_id: 17,
    access_hash: '99'
};

function makeManager(responses = {}) {
    const manager = new AppSecretChatsManager;
    const invokeApi = vi.fn(async(method, params) => {
        const response = responses[method];
        return typeof response === 'function' ? response(params) : (response || {_: 'boolTrue'});
    });
    Object.assign(manager, {
        apiManager: {invokeApi},
        appUsersManager: {
            getUserInput: (userId) => ({_: 'inputUser', user_id: userId, access_hash: '11'})
        },
        appStateManager: {
            getState: vi.fn(async() => ({})),
            pushToState: vi.fn(async() => undefined)
        },
        rootScope: {dispatchEvent: vi.fn()}
    });
    return {manager, invokeApi};
}

describe('AppSecretChatsManager transport boundary', () => {
    it('documents the external crypto and key-storage boundary', () => {
        const {manager} = makeManager();
        expect(manager.getTransportCapabilities()).toEqual({
            transport: 'available',
            payloads: 'caller-encrypted',
            crypto: 'external',
            keyStorage: 'external',
            interoperable: false
        });
    });

    it('routes handshake, history, spam and typing calls with exact TL fields', async() => {
        const {manager, invokeApi} = makeManager({
            'messages.requestEncryption': {_ : 'encryptedChatWaiting', id: 17, access_hash: '99'},
            'messages.acceptEncryption': {_ : 'encryptedChat', id: 17, access_hash: '99'},
            'messages.discardEncryption': {_: 'boolTrue'},
            'messages.readEncryptedHistory': {_: 'boolTrue'},
            'messages.reportEncryptedSpam': {_: 'boolTrue'},
            'messages.setEncryptedTyping': {_: 'boolTrue'}
        });
        await manager.requestEncryption({userId: 4, randomId: 5, gA: new Uint8Array([1])});
        await manager.acceptEncryption({peer: encryptedPeer, gB: new Uint8Array([2]), keyFingerprint: '3'});
        await manager.discardEncryption({chatId: 17, deleteHistory: true});
        await manager.readEncryptedHistory({peer: encryptedPeer, maxDate: 6});
        await manager.reportEncryptedSpam({peer: encryptedPeer});
        await manager.setEncryptedTyping({peer: encryptedPeer, typing: true});
        expect(invokeApi.mock.calls).toEqual([
            ['messages.requestEncryption', {
                user_id: {_: 'inputUser', user_id: 4, access_hash: '11'},
                random_id: 5,
                g_a: new Uint8Array([1])
            }],
            ['messages.acceptEncryption', {
                peer: encryptedPeer,
                g_b: new Uint8Array([2]),
                key_fingerprint: '3'
            }],
            ['messages.discardEncryption', {flags: 1, delete_history: true, chat_id: 17}],
            ['messages.readEncryptedHistory', {peer: encryptedPeer, max_date: 6}],
            ['messages.reportEncryptedSpam', {peer: encryptedPeer}],
            ['messages.setEncryptedTyping', {peer: encryptedPeer, typing: {_: 'boolTrue'}}]
        ]);
    });

    it('reports unavailable crypto only for key exchange and still discards without it', async() => {
        const {manager, invokeApi} = makeManager();
        await expect(manager.requestEncryption({userId: 4, randomId: 5})).rejects.toMatchObject({
            type: SECRET_CRYPTO_UNAVAILABLE,
            message: SECRET_CRYPTO_UNAVAILABLE
        });
        await expect(manager.acceptEncryption({peer: encryptedPeer})).rejects.toMatchObject({
            type: SECRET_CRYPTO_UNAVAILABLE,
            message: SECRET_CRYPTO_UNAVAILABLE
        });
        await manager.discardEncryption({chatId: 17});
        expect(invokeApi).toHaveBeenCalledTimes(1);
        expect(invokeApi).toHaveBeenCalledWith('messages.discardEncryption', {
            flags: 0,
            delete_history: undefined,
            chat_id: 17
        });
    });

    it('keeps only routing metadata and serializes receivedQueue acknowledgements', async() => {
        const {manager, invokeApi} = makeManager({
            'messages.receivedQueue': [1, 2],
            'messages.sendEncrypted': {_: 'messages.sentEncryptedMessage', date: 1},
            'messages.sendEncryptedService': {_: 'messages.sentEncryptedMessage', date: 1},
            'messages.sendEncryptedFile': {_: 'messages.sentEncryptedFile', date: 1},
            'messages.uploadEncryptedFile': {_: 'encryptedFile', id: '10'}
        });
        manager.saveSecretChatMetadata({
            _: 'encryptedChat',
            id: 17,
            access_hash: '99',
            key_fingerprint: '7',
            g_a_or_b: new Uint8Array([9])
        });
        expect(manager.getSecretChatState(17)).not.toHaveProperty('g_a_or_b');
        await manager.receivedQueue({maxQts: 12});
        await manager.sendEncrypted({peer: encryptedPeer, randomId: '1', data: new Uint8Array([3])});
        await manager.sendEncryptedService({peer: encryptedPeer, randomId: '2', data: new Uint8Array([4])});
        await manager.sendEncryptedFile({
            peer: encryptedPeer,
            randomId: '3',
            data: new Uint8Array([5]),
            file: {_: 'inputEncryptedFileUploaded', id: '10', parts: 1, md5_checksum: '', key_fingerprint: 7}
        });
        await manager.uploadEncryptedFile({
            peer: encryptedPeer,
            file: {_: 'inputEncryptedFile', id: '10', access_hash: '11'}
        });
        expect(manager.getEncryptedQueueState()).toMatchObject({
            requestedMaxQts: 12,
            acknowledgedMaxQts: 12,
            lastResultCount: 2
        });
        expect(invokeApi.mock.calls.map(([method]) => method)).toEqual([
            'messages.receivedQueue',
            'messages.sendEncrypted',
            'messages.sendEncryptedService',
            'messages.sendEncryptedFile',
            'messages.uploadEncryptedFile'
        ]);
        expect(invokeApi.mock.calls[0][1]).toEqual({max_qts: 12});
    });

    it('rejects plaintext payloads and non-encrypted upload inputs', async() => {
        const {manager} = makeManager();
        expect(() => manager.sendEncrypted({peer: encryptedPeer, data: 'plaintext'})).toThrow('data_MUST_BE_ENCRYPTED_BYTES');
        expect(() => manager.uploadEncryptedFile({peer: encryptedPeer, file: {_: 'inputFile'}})).toThrow('INPUT_ENCRYPTED_FILE_REQUIRED');
    });
});
