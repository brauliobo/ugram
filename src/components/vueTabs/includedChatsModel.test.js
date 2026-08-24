var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { vi } from 'vitest';
import { createIncludedChatsController } from '@components/vueTabs/includedChatsModel';
function inputPeer(id) {
    return { _: 'inputPeerUser', user_id: id, access_hash: id };
}
function filter() {
    return {
        _: 'dialogFilter',
        id: 4,
        title: { _: 'textWithEntities', text: 'Folder', entities: [] },
        pFlags: { contacts: true, exclude_muted: true },
        pinned_peers: [inputPeer(1), inputPeer(2)],
        include_peers: [inputPeer(1)],
        exclude_peers: [inputPeer(3)],
        pinnedPeerIds: [1, 2],
        includePeerIds: [1],
        excludePeerIds: [3]
    };
}
function createController(type, options) {
    const saved = [];
    const controller = createIncludedChatsController(Object.assign({ filter: filter(), type, limit: 10, getInputPeerById: (id) => __awaiter(this, void 0, void 0, function* () { return inputPeer(id); }), onSetFilter: (nextFilter) => saved.push(nextFilter) }, options));
    return { controller, saved };
}
describe('included chats controller', () => {
    it('mutates included peers, categories, pins, and opposite exclusions', () => __awaiter(void 0, void 0, void 0, function* () {
        const { controller, saved } = createController('included');
        controller.setPeerSelection([1, 3]);
        controller.toggle('contacts');
        controller.toggle('groups');
        const result = yield controller.save();
        expect(saved).toHaveLength(1);
        expect(result.includePeerIds).toEqual([1, 3]);
        expect(result.include_peers).toEqual([inputPeer(1), inputPeer(3)]);
        expect(result.excludePeerIds).toEqual([]);
        expect(result.exclude_peers).toEqual([]);
        expect(result.pinnedPeerIds).toEqual([1]);
        expect(result.pinned_peers).toEqual([inputPeer(1)]);
        expect(result.pFlags).toEqual({ exclude_muted: true, groups: true });
    }));
    it('mutates excluded peers and only replaces excluded categories', () => __awaiter(void 0, void 0, void 0, function* () {
        const { controller } = createController('excluded');
        controller.setPeerSelection([2, 4]);
        controller.toggle('exclude_read');
        const result = yield controller.save();
        expect(result.excludePeerIds).toEqual([2, 4]);
        expect(result.exclude_peers).toEqual([inputPeer(2), inputPeer(4)]);
        expect(result.includePeerIds).toEqual([1]);
        expect(result.include_peers).toEqual([inputPeer(1)]);
        expect(result.pinnedPeerIds).toEqual([1]);
        expect(result.pinned_peers).toEqual([inputPeer(1)]);
        expect(result.pFlags).toEqual({ contacts: true, exclude_muted: true, exclude_read: true });
    }));
    it('normalizes selector keys and enforces the folder peer limit after initial peers', () => {
        const onLimitReached = vi.fn();
        const { controller } = createController('included', { limit: 1, onLimitReached });
        const snapshots = [];
        controller.subscribe((snapshot) => snapshots.push(snapshot.selected));
        expect(controller.canSelect('2')).toBe(false);
        expect(controller.toggle('2')).toBe(false);
        expect(onLimitReached).toHaveBeenCalledOnce();
        controller.toggle(1);
        expect(controller.toggle('-2')).toBe(true);
        expect(controller.getSnapshot().peerIds).toEqual([-2]);
        expect(snapshots[snapshots.length - 1]).toEqual(['contacts', -2]);
    });
});
