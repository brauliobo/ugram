import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import {AppMessagesManager} from '@appManagers/appMessagesManager';

const peerId = (42).toPeerId(false);

function createManager() {
    const manager = new AppMessagesManager();
    const invokeApi = vi.fn().mockResolvedValue({_: 'boolTrue'});
    const processLocalUpdate = vi.fn();
    Object.assign(manager, {
        apiManager: {invokeApi},
        apiUpdatesManager: {processLocalUpdate},
        appPeersManager: {
            getInputPeerById: vi.fn(() => ({_: 'inputPeerUser', user_id: 42, access_hash: 'hash'})),
            getOutputPeer: vi.fn(() => ({_: 'peerUser', user_id: 42}))
        },
        isEphemeralMessage: () => false,
        rootScope: {dispatchEvent: vi.fn()}
    });
    return {manager, invokeApi, processLocalUpdate};
}

describe('AppMessagesManager transcription feedback', () => {
    it('keeps the transcription id while processing the transcription result', async() => {
        const {manager, processLocalUpdate} = createManager();
        manager.apiManager.invokeApiSingleProcess = vi.fn(({processResult}) => Promise.resolve(processResult({
            _: 'messages.transcribedAudio',
            pFlags: {},
            text: 'hello',
            transcription_id: '123'
        })));
        const message = {id: 7, mid: 7, peerId};

        await manager.transcribeAudio(message);

        expect(manager.getTranscriptionState(message)).toEqual({
            transcriptionId: '123',
            rated: false
        });
        expect(processLocalUpdate).toHaveBeenCalledWith(expect.objectContaining({
            transcription_id: '123',
            msg_id: 7
        }));
    });

    it('rates a transcription once and suppresses duplicate in-flight requests', async() => {
        const {manager, invokeApi} = createManager();
        const message = {id: 7, mid: 7, peerId, transcription_id: '123'};

        const first = manager.rateTranscribedAudio(message, true);
        const second = manager.rateTranscribedAudio(message, false);

        await expect(first).resolves.toBe(true);
        await expect(second).resolves.toBe(true);
        expect(invokeApi).toHaveBeenCalledOnce();
        expect(invokeApi).toHaveBeenCalledWith('messages.rateTranscribedAudio', {
            peer: {_: 'inputPeerUser', user_id: 42, access_hash: 'hash'},
            msg_id: 7,
            transcription_id: '123',
            good: true
        });
        await expect(manager.rateTranscribedAudio(message, false)).resolves.toBe(false);
        expect(manager.rootScope.dispatchEvent).toHaveBeenCalledWith('message_transcription_rated', {
            peerId,
            mid: 7,
            good: true
        });
    });

    it('does not expose feedback before a server transcription id is known', async() => {
        const {manager, invokeApi} = createManager();
        const message = {id: 7, mid: 7, peerId};

        expect(manager.getTranscriptionState(message)).toBeUndefined();
        await expect(manager.rateTranscribedAudio(message, true)).resolves.toBe(false);
        expect(invokeApi).not.toHaveBeenCalled();
    });
});
