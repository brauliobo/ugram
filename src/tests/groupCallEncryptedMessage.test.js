import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import {deserializeGroupCallMessage, serializeGroupCallMessage} from '@lib/calls/e2e/groupCallMessage';
import {E2eCall} from '@lib/calls/e2e/call';
import {ensureCryptoReady, bytesToHex} from '@lib/calls/e2e/crypto';
import {PrivateKey} from '@lib/calls/e2e/keys';
import GroupCallInstance from '@lib/calls/groupCallInstance';
import {mockBackend} from '@/tests/helpers/mockBackend';

function participantFor(userId, key) {
    return {
        userId,
        publicKey: key.publicKeyBytes,
        canAddUsers: true,
        canRemoveUsers: true,
        version: 1
    };
}

describe('group-call encrypted messages', () => {
    it('serializes the official JSON envelope and filters unsupported entities', () => {
        const bytes = serializeGroupCallMessage('1234567890123', {
            text: 'hello',
            entities: [
                {_: 'messageEntityBold', offset: 0, length: 5},
                {_: 'messageEntityUrl', offset: 0, length: 5},
                {_: 'messageEntityItalic', offset: 9, length: 1}
            ]
        });
        const parsed = deserializeGroupCallMessage(bytes);
        expect(parsed).toEqual({
            randomId: '1234567890123',
            message: {
                _: 'textWithEntities',
                text: 'hello',
                entities: [{_: 'messageEntityBold', offset: 0, length: 5}]
            }
        });
    });

    it('round-trips through the TdE2E packet crypto used by conferences', async() => {
        await ensureCryptoReady();
        const alice = PrivateKey.fromSeed(new Uint8Array(32).fill(31));
        const bob = PrivateKey.fromSeed(new Uint8Array(32).fill(32));
        const aliceId = BigInt(1301);
        const bobId = BigInt(1302);
        const zero = await E2eCall.createZeroBlock(alice, {
            participants: [participantFor(aliceId, alice)],
            externalPermissions: 3
        });
        const aliceCall = await E2eCall.create(aliceId, alice, zero);
        const selfAdd = await E2eCall.createSelfAddBlock(bob, zero, participantFor(bobId, bob));
        await aliceCall.applyBlockBytes(selfAdd);
        const bobCall = await E2eCall.create(bobId, bob, selfAdd);
        const input = serializeGroupCallMessage('42', {text: 'secret'});
        const encrypted = await aliceCall.encrypt(0, input, 0);
        const decrypted = await bobCall.decrypt(aliceId, 0, encrypted);
        expect(bytesToHex(decrypted)).toBe(bytesToHex(input));
        expect(deserializeGroupCallMessage(decrypted)).toEqual({
            randomId: '42',
            message: {_: 'textWithEntities', text: 'secret', entities: []}
        });
    });

    it('shows local messages immediately and deduplicates echoed random ids', async() => {
        let payload;
        const saveGroupCallMessage = vi.fn();
        const instance = Object.create(GroupCallInstance.prototype);
        Object.assign(instance, {
            id: 'call-1',
            e2e: {
                encryptGroupCallMessage: async(bytes) => {
                    payload = bytes;
                    return bytes;
                },
                decryptGroupCallMessage: async() => payload
            },
            encryptedMessageIds: new Map(),
            nextEncryptedMessageId: -1,
            managers: ((__m) => { mockBackend({calls: {...__m.appGroupCallsManager, ...(__m.appGroupCallsManager?.saveApiParticipant ? {saveParticipant: __m.appGroupCallsManager.saveApiParticipant} : {})}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}}); return __m; })({
                appGroupCallsManager: {
                    sendGroupCallEncryptedMessage: vi.fn(async() => true),
                    saveGroupCallMessage
                },
                appPeersManager: {}
            }),
            selfUserId: 1301n,
            log: {warn: vi.fn()}
        });
        await instance.sendGroupCallMessage('hello');
        await instance.receiveEncryptedGroupCallMessage({_: 'peerUser', user_id: 1302n}, payload);
        expect(saveGroupCallMessage).toHaveBeenCalledTimes(1);
        expect(saveGroupCallMessage.mock.calls[0][1].message.text).toBe('hello');
    });
});
