var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createRoot } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@helpers/peerIdPolyfill';
const mocks = vi.hoisted(() => ({
    hideToast: vi.fn(),
    toast: vi.fn(),
    toastNew: vi.fn()
}));
vi.mock('@components/toast', () => mocks);
import { default as createCommunityPendingRequestActions } from '@components/communities/communityPendingRequestActions';
const request = (channelId) => ({
    _: 'communityPeerRequest',
    pFlags: { visible: true },
    peer: { _: 'peerChannel', channel_id: channelId },
    requested_by: 1,
    date: 1
});
describe('community pending request actions', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });
    it('restores a staged row and skips the RPC when Undo is clicked', () => {
        const apply = vi.fn().mockResolvedValue(undefined);
        let actions;
        const dispose = createRoot((dispose) => {
            actions = createCommunityPendingRequestActions({
                apply,
                onError: vi.fn()
            });
            return dispose;
        });
        const value = request(10);
        const peerId = 10..toPeerId(true);
        actions.stage(value, false);
        expect(actions.stagedPeerIds().has(peerId)).toBe(true);
        expect(apply).not.toHaveBeenCalled();
        const [content, onClose] = mocks.toast.mock.calls[0];
        content.querySelector('a').click();
        onClose();
        expect(actions.stagedPeerIds().has(peerId)).toBe(false);
        expect(mocks.hideToast).toHaveBeenCalledOnce();
        expect(apply).not.toHaveBeenCalled();
        dispose();
    });
    it('commits after the Undo toast closes and flushes on cleanup', () => __awaiter(void 0, void 0, void 0, function* () {
        const apply = vi.fn().mockResolvedValue(undefined);
        let actions;
        const dispose = createRoot((dispose) => {
            actions = createCommunityPendingRequestActions({
                apply,
                onError: vi.fn()
            });
            return dispose;
        });
        const first = request(10);
        const second = request(11);
        actions.stage(first, true);
        const onFirstClose = mocks.toast.mock.calls[0][1];
        onFirstClose();
        yield actions.flush();
        expect(apply).toHaveBeenCalledWith(first, true);
        actions.stage(second, false);
        dispose();
        yield vi.waitFor(() => {
            expect(apply).toHaveBeenCalledWith(second, false);
        });
    }));
});
