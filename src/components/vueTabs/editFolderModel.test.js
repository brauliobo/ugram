var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEmptyFolder } from '@components/vueTabs/chatFoldersModel';
import { createEditFolderController } from '@components/vueTabs/editFolderModel';
import {mockBackend} from '@/tests/helpers/mockBackend';
function invite(url = 'https://t.me/+folder') {
    return {
        _: 'exportedChatlistInvite',
        title: 'Folder',
        url,
        peers: [{ _: 'peerUser', user_id: 10 }]
    };
}
function managers(saved = []) {
    return ((__m) => { mockBackend({dialogs: {...__m.filtersStorage}, session: {...__m.apiManager, ...(__m.apiManager?.getBaseDcId ? {getPrimaryEndpointId: __m.apiManager.getBaseDcId} : {})}}); return __m; })({
        filtersStorage: {
            reloadMissingPeerIds: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; })),
            getExportedInvites: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return []; })),
            createDialogFilter: vi.fn((filter) => __awaiter(this, void 0, void 0, function* () {
                saved.push(filter);
                return filter;
            })),
            updateDialogFilter: vi.fn((filter) => __awaiter(this, void 0, void 0, function* () {
                saved.push(filter);
                return filter;
            })),
            exportChatlistInvite: vi.fn((filter) => __awaiter(this, void 0, void 0, function* () { return ({ filter: filter, invite: invite() }); })),
            deleteExportedInvite: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; }))
        },
        apiManager: {
            getLimit: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return 3; }))
        }
    });
}
describe('editFolderModel', () => {
    it('requires a name and an included chat/category before saving', () => __awaiter(void 0, void 0, void 0, function* () {
        const saved = [];
        const folderManagers = managers(saved);
        const controller = createEditFolderController({
            payload: { initFilter: createEmptyFolder() },
            managers: folderManagers,
            deleteFolder: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }))
        });
        yield controller.load();
        expect(controller.validate()).toBe('name');
        controller.setTitle('Work');
        expect(controller.validate()).toBe('include');
        controller.toggleCategory('groups');
        expect(controller.validate()).toBeUndefined();
        yield expect(controller.save()).resolves.toBeDefined();
        expect(saved).toHaveLength(1);
        expect(controller.getSnapshot().isDirty).toBe(false);
        controller.dispose();
    }));
    it('saves a folder before exporting a shared invite and removes invites through storage', () => __awaiter(void 0, void 0, void 0, function* () {
        const initial = createEmptyFolder();
        initial.id = 7;
        initial.title.text = 'Work';
        initial.includePeerIds = [10];
        initial.include_peers = [{ _: 'inputPeerUser', user_id: 10, access_hash: 1 }];
        const folderManagers = managers();
        const controller = createEditFolderController({
            payload: { initFilter: initial },
            managers: folderManagers,
            deleteFolder: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }))
        });
        yield controller.load();
        const created = yield controller.createInvite();
        expect(created === null || created === void 0 ? void 0 : created.url).toBe('https://t.me/+folder');
        expect(folderManagers.filtersStorage.exportChatlistInvite).toHaveBeenCalledOnce();
        yield controller.deleteInvite(created);
        expect(folderManagers.filtersStorage.deleteExportedInvite).toHaveBeenCalledWith(7, 'https://t.me/+folder');
        controller.dispose();
    }));
    it('tracks emoticon selection, normalization, clearing, and save payload', () => __awaiter(void 0, void 0, void 0, function* () {
        const saved = [];
        const initial = createEmptyFolder();
        initial.id = 9;
        initial.title.text = 'Music';
        initial.pFlags = {groups: true};
        const folderManagers = managers(saved);
        const controller = createEditFolderController({
            payload: {initFilter: initial},
            managers: folderManagers,
            deleteFolder: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }))
        });
        yield controller.load();
        expect(controller.getSnapshot().emoticon).toBe('');
        expect(controller.getSnapshot().isDirty).toBe(false);

        controller.setEmoticon('❤');
        expect(controller.getSnapshot().emoticon).toBe('❤️');
        expect(controller.getSnapshot().filter.emoticon).toBe('❤️');
        expect(controller.getSnapshot().isDirty).toBe(true);

        controller.setEmoticon('');
        expect(controller.getSnapshot().emoticon).toBe('');
        expect(controller.getSnapshot().filter.emoticon).toBeUndefined();
        expect(controller.getSnapshot().isDirty).toBe(false);

        controller.setEmoticon('🎵');
        expect(controller.getSnapshot().isDirty).toBe(true);
        yield expect(controller.save()).resolves.toMatchObject({emoticon: '🎵'});
        expect(saved[0].emoticon).toBe('🎵');
        expect(controller.getSnapshot().isDirty).toBe(false);

        controller.setEmoticon('   ');
        expect(controller.getSnapshot().isDirty).toBe(true);
        yield expect(controller.save()).resolves.toBeDefined();
        expect(saved[1].emoticon).toBeUndefined();
        controller.dispose();
    }));
});
