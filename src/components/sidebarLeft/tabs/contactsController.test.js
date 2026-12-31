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
import { createContactsController } from '@components/sidebarLeft/tabs/contactsController';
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
        clear: vi.fn(() => peerIds.splice(0)),
        create: vi.fn(),
        add: vi.fn((peerId) => {
            if (!peerIds.includes(peerId))
                peerIds.push(peerId);
        }),
        delete: vi.fn((peerId) => {
            const index = peerIds.indexOf(peerId);
            if (index !== -1)
                peerIds.splice(index, 1);
        })
    };
    return { list, peerIds };
}
function deferred() {
    let resolve;
    const promise = new Promise((resolvePromise) => resolve = resolvePromise);
    return { promise, resolve };
}
describe('contacts controller', () => {
    it('ignores an obsolete contacts response and paginates the current query', () => __awaiter(void 0, void 0, void 0, function* () {
        const first = deferred();
        const second = deferred();
        const requests = [first.promise, second.promise];
        const { list, peerIds } = createList();
        const controller = createContactsController({
            getContactsPeerIds: vi.fn(() => requests.shift()),
            isContact: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return true; })),
            list,
            getPageSize: () => 1
        });
        const firstOpen = controller.open('old');
        const secondOpen = controller.open('new');
        first.resolve([1]);
        yield firstOpen;
        expect(list.create).not.toHaveBeenCalled();
        second.resolve([2, 3]);
        yield secondOpen;
        expect(peerIds).toEqual([2]);
        controller.loadMore();
        expect(peerIds).toEqual([2, 3]);
    }));
    it('updates the visible list from contacts events and unregisters on dispose', () => __awaiter(void 0, void 0, void 0, function* () {
        const events = createEventSource();
        const { list, peerIds } = createList();
        const controller = createContactsController({
            getContactsPeerIds: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return [1]; })),
            isContact: vi.fn((userId) => __awaiter(void 0, void 0, void 0, function* () { return userId === 2; })),
            list,
            getPageSize: () => 10,
            eventSource: events.source
        });
        yield controller.open();
        events.dispatch(BACKEND_EVENTS.CONTACTS_UPDATE, 2);
        yield Promise.resolve();
        expect(peerIds).toEqual([1, 2..toPeerId()]);
        controller.dispose();
        events.dispatch(BACKEND_EVENTS.CONTACTS_UPDATE, 1);
        yield Promise.resolve();
        expect(peerIds).toEqual([1, 2..toPeerId()]);
    }));
    it('publishes loading, empty, and retryable error states', () => __awaiter(void 0, void 0, void 0, function* () {
        const getContactsPeerIds = vi.fn()
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce([]);
        const {list} = createList();
        const controller = createContactsController({
            getContactsPeerIds,
            isContact: vi.fn(),
            list,
            getPageSize: () => 10
        });
        const snapshots = [];
        controller.subscribe((state) => snapshots.push(state));
        yield controller.open('Ada');
        expect(snapshots.at(-1)).toMatchObject({isLoading: false, hasLoaded: false, isEmpty: false, query: 'Ada'});
        expect(snapshots.at(-1).error).toBeInstanceOf(Error);
        yield controller.open('Ada');
        expect(snapshots.at(-1)).toMatchObject({isLoading: false, hasLoaded: true, isEmpty: true, error: undefined, query: 'Ada'});
    }));
    it('refreshes an active search when contacts change', () => __awaiter(void 0, void 0, void 0, function* () {
        const events = createEventSource();
        const {list} = createList();
        const getContactsPeerIds = vi.fn(() => Promise.resolve([1]));
        const controller = createContactsController({
            getContactsPeerIds,
            isContact: vi.fn(),
            list,
            getPageSize: () => 10,
            eventSource: events.source
        });
        yield controller.open('Ada');
        events.dispatch(BACKEND_EVENTS.CONTACTS_UPDATE, 2);
        yield Promise.resolve();
        yield Promise.resolve();
        expect(getContactsPeerIds).toHaveBeenCalledTimes(2);
        expect(getContactsPeerIds).toHaveBeenLastCalledWith('Ada', undefined, 'online');
        controller.dispose();
    }));
    it('keeps previous contacts visible until the replacement query resolves', async() => {
        const reload = deferred();
        const getContactsPeerIds = vi.fn()
            .mockResolvedValueOnce([1, 2])
            .mockReturnValueOnce(reload.promise);
        const {list, peerIds} = createList();
        const controller = createContactsController({
            getContactsPeerIds,
            isContact: vi.fn(),
            list,
            getPageSize: () => 10
        });
        await controller.open();
        expect(peerIds).toEqual([1, 2]);
        expect(list.clear).toHaveBeenCalledTimes(1);

        const nextOpen = controller.open('Ada');
        expect(list.clear).toHaveBeenCalledTimes(1);
        expect(peerIds).toEqual([1, 2]);

        reload.resolve([3]);
        await nextOpen;
        expect(list.clear).toHaveBeenCalledTimes(2);
        expect(peerIds).toEqual([3]);
        controller.dispose();
    });
});
