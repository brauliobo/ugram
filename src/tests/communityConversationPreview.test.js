var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { describe, expect, it, vi } from 'vitest';
import { AppMessagesManager, HistoryType } from '@appManagers/appMessagesManager';
function createPreviewManager() {
    const manager = Object.create(AppMessagesManager.prototype);
    manager.conversationPreviewPromises = new Map();
    manager.conversationPreviewLoadQueue = {
        push: ({ load }) => {
            void load();
        }
    };
    manager.getDialogOnly = vi.fn();
    manager.getMessageByPeer = vi.fn();
    manager.getHistory = vi.fn();
    return manager;
}
describe('Community conversation previews', () => {
    it('deduplicates preview loads and uses preview-only history', () => __awaiter(void 0, void 0, void 0, function* () {
        const manager = createPreviewManager();
        const peerId = 1;
        const message = { mid: 7 };
        let resolveHistory;
        manager.getHistory.mockReturnValue(new Promise((resolve) => {
            resolveHistory = resolve;
        }));
        manager.getMessageByPeer.mockReturnValue(message);
        const first = manager.loadConversationPreviews([peerId]);
        const second = manager.loadConversationPreviews([peerId, peerId]);
        expect(manager.getHistory).toHaveBeenCalledOnce();
        expect(manager.getHistory).toHaveBeenCalledWith({
            peerId,
            limit: 1,
            previewOnly: true
        });
        resolveHistory({ history: [message.mid] });
        yield expect(first).resolves.toEqual([{
                peerId,
                dialog: undefined,
                lastMessage: message
            }]);
        yield expect(second).resolves.toEqual([{
                peerId,
                dialog: undefined,
                lastMessage: message
            }]);
    }));
    it('does not turn a peer forbidden when a preview is inaccessible', () => __awaiter(void 0, void 0, void 0, function* () {
        const manager = Object.create(AppMessagesManager.prototype);
        manager.apiManager = {
            invokeApiSingle: vi.fn().mockRejectedValue({
                type: 'CHANNEL_PRIVATE'
            })
        };
        manager.appPeersManager = {
            getInputPeerById: vi.fn(() => ({ _: 'inputPeerEmpty' }))
        };
        manager.appChatsManager = {
            getChat: vi.fn()
        };
        manager.saveApiResult = vi.fn();
        yield expect(manager.requestHistory({
            peerId: 1,
            historyType: HistoryType.Chat,
            limit: 1,
            previewOnly: true
        })).rejects.toMatchObject({ type: 'CHANNEL_PRIVATE' });
        expect(manager.appChatsManager.getChat).not.toHaveBeenCalled();
    }));
});
