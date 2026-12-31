var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEditChatInviteLinkController, getEditChatInviteLinkInitialDraft, normalizeEditChatInviteLinkDraft } from '@components/vueTabs/editChatInviteLinkModel';
import {mockBackend} from '@/tests/helpers/mockBackend';
function invite() {
    return {
        _: 'chatInviteExported',
        link: 'https://t.me/+existing',
        title: 'Existing',
        admin_id: 10,
        date: 100,
        start_date: 100,
        usage: 3,
        usage_limit: 10,
        pFlags: { request_needed: true }
    };
}
describe('editChatInviteLinkModel', () => {
    it('normalizes drafts and keeps remaining usage separate from server usage', () => {
        const initial = getEditChatInviteLinkInitialDraft(invite());
        expect(initial).toMatchObject({ title: 'Existing', usageLimit: 7, requestNeeded: true });
        expect(normalizeEditChatInviteLinkDraft({
            title: '  New title ',
            expireDate: 15.8,
            usageLimit: 20000,
            requestNeeded: false,
            stars: 12.9
        })).toEqual({
            title: 'New title',
            expireDate: 15,
            usageLimit: 9999,
            requestNeeded: false,
            stars: 12
        });
    });
    it('uses export for new links and edit for existing links, then finishes once', () => __awaiter(void 0, void 0, void 0, function* () {
        const exported = Object.assign(Object.assign({}, invite()), { link: 'https://t.me/+new', title: 'New' });
        const exportChatInvite = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return exported; }));
        const editExportedChatInvite = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return ({ invite: Object.assign(Object.assign({}, invite()), { title: 'Updated' }) }); }));
        const finished = vi.fn();
        const close = vi.fn();
        const managers = ((__m) => { mockBackend({chats: {...__m.appChatsManager, ...__m.appChatInvitesManager}}); return __m; })({
            appChatsManager: { isBroadcast: () => __awaiter(void 0, void 0, void 0, function* () { return true; }) },
            appChatInvitesManager: { exportChatInvite, editExportedChatInvite }
        });
        const create = createEditChatInviteLinkController({
            payload: { chatId: 77 },
            managers,
            onFinish: finished,
            close
        });
        const created = yield create.save({ title: 'New', requestNeeded: false, stars: 50 });
        expect(created).toBe(exported);
        expect(exportChatInvite).toHaveBeenCalledWith(expect.objectContaining({ chatId: 77, title: 'New', stars: 50 }));
        expect(finished).toHaveBeenCalledWith(exported);
        expect(close).toHaveBeenCalledTimes(1);
        create.dispose();
        const edit = createEditChatInviteLinkController({
            payload: { chatId: 77, invite: invite() },
            managers,
            close
        });
        yield edit.save({ title: 'Updated', requestNeeded: true, usageLimit: 4 });
        expect(editExportedChatInvite).toHaveBeenCalledWith(expect.objectContaining({
            chatId: 77,
            link: 'https://t.me/+existing',
            title: 'Updated',
            usageLimit: 4
        }));
        edit.dispose();
    }));
});
