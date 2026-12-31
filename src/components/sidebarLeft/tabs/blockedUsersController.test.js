var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import '@helpers/peerIdPolyfill';
import { describe, expect, it, vi } from 'vitest';
import { createBlockedUsersController } from '@components/sidebarLeft/tabs/blockedUsersController';
import {BACKEND_EVENTS} from '@backend';
function createEventSource() {
    const listeners = new Map();
    const source = {
        addEventListener(name, listener) {
            let set = listeners.get(name);
            if (!set)
                listeners.set(name, set = new Set());
            set.add(listener);
        },
        removeEventListener(name, listener) {
            var _a;
            (_a = listeners.get(name)) === null || _a === void 0 ? void 0 : _a.delete(listener);
        }
    };
    return {
        source,
        dispatch(name, value) {
            var _a;
            (_a = listeners.get(name)) === null || _a === void 0 ? void 0 : _a.forEach((listener) => listener(value));
        }
    };
}
function createList() {
    const peerIds = [];
    const list = {
        count: () => peerIds.length,
        has: (peerId) => peerIds.includes(peerId),
        add: vi.fn((peerId) => {
            if (!peerIds.includes(peerId))
                peerIds.push(peerId);
        }),
        remove: vi.fn((peerId) => {
            const index = peerIds.indexOf(peerId);
            if (index !== -1)
                peerIds.splice(index, 1);
        })
    };
    return { list, peerIds };
}
describe('blocked users controller', () => {
    it('loads the initial page, appends more users, and stops at the server count', () => __awaiter(void 0, void 0, void 0, function* () {
        const { list, peerIds } = createList();
        const getBlocked = vi.fn()
            .mockResolvedValueOnce({ count: 3, peerIds: [3, 4] })
            .mockResolvedValueOnce({ count: 3, peerIds: [] });
        const controller = createBlockedUsersController({
            peerIds: [1],
            getBlocked,
            toggleBlock: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { })),
            list,
            loadCount: 2
        });
        controller.start();
        yield controller.loadMore();
        expect(peerIds).toEqual([1, 3, 4]);
        yield controller.loadMore();
        expect(getBlocked).toHaveBeenCalledTimes(1);
    }));
    it('reflects block events, forwards actions, and cleans up listeners', () => __awaiter(void 0, void 0, void 0, function* () {
        const events = createEventSource();
        const { list, peerIds } = createList();
        const toggleBlock = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { }));
        const controller = createBlockedUsersController({
            peerIds: [],
            getBlocked: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return ({ count: 0, peerIds: [] }); })),
            toggleBlock,
            list,
            eventSource: events.source
        });
        controller.block(7);
        controller.unblock(7);
        expect(toggleBlock).toHaveBeenNthCalledWith(1, 7, true);
        expect(toggleBlock).toHaveBeenNthCalledWith(2, 7, false);
        events.dispatch(BACKEND_EVENTS.PEER_BLOCK, { peerId: 7, blocked: true });
        expect(peerIds).toEqual([7]);
        events.dispatch(BACKEND_EVENTS.PEER_BLOCK, { peerId: 7, blocked: false });
        expect(peerIds).toEqual([]);
        controller.dispose();
        events.dispatch(BACKEND_EVENTS.PEER_BLOCK, { peerId: 8, blocked: true });
        expect(peerIds).toEqual([]);
    }));
});
