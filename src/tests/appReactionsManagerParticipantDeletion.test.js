var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { AppReactionsManager } from '@appManagers/appReactionsManager';
import '@helpers/peerIdPolyfill';
const fire = { _: 'reactionEmoji', emoticon: '🔥' };
const peerId = 100..toPeerId(true);
const participantPeerId = 200..toPeerId(false);
const reactions = {
    _: 'messageReactions',
    pFlags: {},
    results: [{ _: 'reactionCount', reaction: fire, count: 1 }]
};
const message = (mid) => ({
    _: 'message',
    pFlags: {},
    id: mid,
    mid,
    peerId,
    fromId: participantPeerId,
    date: 1,
    message: '',
    reactions
});
describe('AppReactionsManager.deleteParticipantReactions', () => {
    it('reconciles a bounded newest set after the Bool-only bulk response', () => __awaiter(void 0, void 0, void 0, function* () {
        const storage = new Map();
        storage.set(-1, message(-1));
        for (let mid = 1; mid <= 102; ++mid) {
            storage.set(mid, message(mid));
        }
        const invokeApiSingle = vi.fn().mockResolvedValue(true);
        const getMessagesReactions = vi.fn().mockResolvedValue(undefined);
        const manager = Object.assign(Object.create(AppReactionsManager.prototype), {
            appMessagesManager: { getHistoryMessagesStorage: () => storage },
            appPeersManager: {
                getInputPeerById: (id) => ({ id }),
                getOutputPeer: () => ({ _: 'peerChannel', channel_id: 100 }),
                isForum: () => false,
                isBotforum: () => false
            },
            apiManager: { invokeApiSingle },
            apiUpdatesManager: { processLocalUpdate: vi.fn() },
            getMessagesReactions
        });
        yield manager.deleteParticipantReactions({ peerId, participantPeerId });
        expect(invokeApiSingle).toHaveBeenCalledWith('messages.deleteParticipantReactions', {
            peer: { id: peerId },
            participant: { id: participantPeerId }
        });
        expect(getMessagesReactions).toHaveBeenCalledOnce();
        expect(getMessagesReactions).toHaveBeenCalledWith(peerId, Array.from({ length: 100 }, (_, idx) => 102 - idx));
    }));
    it('keeps a successful deletion successful when reconciliation fails', () => __awaiter(void 0, void 0, void 0, function* () {
        const manager = Object.assign(Object.create(AppReactionsManager.prototype), {
            appMessagesManager: { getHistoryMessagesStorage: () => new Map([[1, message(1)]]) },
            appPeersManager: {
                getInputPeerById: (id) => ({ id }),
                getOutputPeer: () => ({ _: 'peerChannel', channel_id: 100 }),
                isForum: () => false,
                isBotforum: () => false
            },
            apiManager: { invokeApiSingle: vi.fn().mockResolvedValue(true) },
            apiUpdatesManager: { processLocalUpdate: vi.fn() },
            getMessagesReactions: vi.fn().mockRejectedValue(new Error('refresh failed'))
        });
        yield expect(manager.deleteParticipantReactions({ peerId, participantPeerId })).resolves.toBe(true);
    }));
});
describe('AppReactionsManager.reportParticipantReaction', () => {
    it('reports the reacting participant instead of the message author', () => __awaiter(void 0, void 0, void 0, function* () {
        const invokeApiSingle = vi.fn().mockResolvedValue(true);
        const manager = Object.assign(Object.create(AppReactionsManager.prototype), {
            appPeersManager: {
                getInputPeerById: (id) => ({ id })
            },
            apiManager: { invokeApiSingle }
        });
        yield manager.reportParticipantReaction({ peerId, mid: 17, participantPeerId });
        expect(invokeApiSingle).toHaveBeenCalledWith('messages.reportReaction', {
            peer: { id: peerId },
            id: 17,
            reaction_peer: { id: participantPeerId }
        });
    }));
});
