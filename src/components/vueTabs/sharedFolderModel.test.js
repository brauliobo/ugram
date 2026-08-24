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
import { createSharedFolderController, canSelectSharedFolderPeer } from '@components/vueTabs/sharedFolderModel';
function filter() {
    return {
        _: 'dialogFilterChatlist',
        id: 7,
        title: { _: 'textWithEntities', text: 'Team folder', entities: [] },
        include_peers: [],
        exclude_peers: [],
        pinned_peers: [],
        pFlags: {}
    };
}
function invite(peers) {
    return {
        _: 'exportedChatlistInvite',
        title: 'Team folder',
        url: 'https://t.me/+test',
        peers
    };
}
function chatPeer(id) {
    return { _: 'peerChannel', channel_id: id };
}
function chat(id, creator = false) {
    return {
        _: 'channel',
        id,
        access_hash: id,
        title: `Chat ${id}`,
        photo: { _: 'chatPhotoEmpty' },
        date: 1,
        pFlags: { megagroup: true },
        usernames: creator ? [{ _: 'username', username: `chat${id}`, pFlags: { active: true } }] : [],
        admin_rights: creator ? { _: 'chatAdminRights', pFlags: { invite_links: true } } : undefined
    };
}
function user(id) {
    return {
        _: 'user',
        id,
        access_hash: id,
        first_name: 'Private',
        pFlags: {}
    };
}
describe('sharedFolderModel', () => {
    it('tracks eligible selections and manager-backed edits', () => __awaiter(void 0, void 0, void 0, function* () {
        const existing = chat(101, true);
        const eligible = chat(202, true);
        const filtersStorage = {
            editExportedInvite: vi.fn((_id, _url, peerIds) => __awaiter(void 0, void 0, void 0, function* () { return (Object.assign(Object.assign({}, invite([chatPeer(101), chatPeer(202)])), { peers: peerIds.map((peerId) => peerId === -202 ? chatPeer(202) : chatPeer(101)) })); })),
            deleteExportedInvite: vi.fn()
        };
        const controller = createSharedFolderController({
            payload: { filter: filter(), chatlistInvite: invite([chatPeer(101)]) },
            managers: {
                appPeersManager: { getPeer: vi.fn((peerId) => __awaiter(void 0, void 0, void 0, function* () { return peerId === -101 ? existing : eligible; })) },
                filtersStorage
            }
        });
        expect(controller.canSelectPeer(user(9))).toBe(false);
        expect(controller.canSelectPeer(eligible)).toBe(true);
        controller.setSelection([-101, -202]);
        expect(controller.getSnapshot()).toMatchObject({ selectedCount: 2, isDirty: true, titleText: 'Team folder' });
        yield controller.save();
        expect(filtersStorage.editExportedInvite).toHaveBeenCalledWith(7, 'https://t.me/+test', [-101, -202], 'Team folder');
        expect(controller.getSnapshot().isDirty).toBe(false);
    }));
    it('preserves delete events and confirmation state', () => __awaiter(void 0, void 0, void 0, function* () {
        const onDelete = vi.fn();
        const filtersStorage = {
            editExportedInvite: vi.fn(),
            deleteExportedInvite: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return true; }))
        };
        const controller = createSharedFolderController({
            payload: { filter: filter(), chatlistInvite: invite([chatPeer(101)]) },
            managers: {
                appPeersManager: { getPeer: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return chat(101, true); })) },
                filtersStorage
            },
            onDelete
        });
        controller.setSelection([]);
        expect(controller.isConfirmationNeeded()).toBe(true);
        yield controller.deleteInvite();
        expect(filtersStorage.deleteExportedInvite).toHaveBeenCalledWith(7, 'https://t.me/+test');
        expect(onDelete).toHaveBeenCalledOnce();
    }));
    it('requires an invite and either a public username or invite-link rights', () => {
        expect(canSelectSharedFolderPeer(chat(1, true), false)).toBe(false);
        expect(canSelectSharedFolderPeer(chat(1, true), true)).toBe(true);
        expect(canSelectSharedFolderPeer(chat(2), true)).toBe(false);
    });
});
