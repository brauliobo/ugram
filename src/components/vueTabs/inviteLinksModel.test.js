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
import { createChatInviteLinkController, createChatInviteLinksController } from '@components/vueTabs/inviteLinksModel';
import {mockBackend} from '@/tests/helpers/mockBackend';
function invite(link, title, extra = {}) {
    return Object.assign({ _: 'chatInviteExported', link,
        title, admin_id: 10, date: 100, start_date: 100, expire_date: 0, usage_limit: 0, usage: 0, requested: 0, pFlags: {} }, extra);
}
function chat() {
    return {
        _: 'channel',
        id: 77,
        title: 'Preview channel',
        usernames: [{ username: 'preview', pFlags: { active: true } }],
        pFlags: { broadcast: true, creator: true }
    };
}
function full() {
    return {
        _: 'channelFull',
        id: 77,
        about: '',
        pFlags: {},
        exported_invite: invite('https://t.me/+primary', 'Primary')
    };
}
describe('inviteLinksModel', () => {
    it('filters and preserves create, edit, revoke, and delete actions through managers', () => __awaiter(void 0, void 0, void 0, function* () {
        const first = invite('https://t.me/+first', 'First link');
        const second = invite('https://t.me/+second', 'Second link');
        const revoked = invite('https://t.me/+revoked', 'Revoked link', { pFlags: { revoked: true } });
        const calls = [];
        const managers = ((__m) => { mockBackend({chats: {...__m.appChatsManager, ...__m.appChatInvitesManager}, profile: {...__m.appProfileManager}}); return __m; })({
            appChatsManager: { getChat: () => __awaiter(void 0, void 0, void 0, function* () { return chat(); }) },
            appProfileManager: { getChatFull: () => __awaiter(void 0, void 0, void 0, function* () { return full(); }) },
            appChatInvitesManager: {
                getExportedChatInvites: (_a) => __awaiter(void 0, [_a], void 0, function* ({ revoked: isRevoked }) {
                    return ({
                        _: 'messages.exportedChatInvites',
                        count: isRevoked ? 1 : 2,
                        invites: isRevoked ? [revoked] : [first, second],
                        users: []
                    });
                }),
                getAdminsWithInvites: () => __awaiter(void 0, void 0, void 0, function* () { return ({ _: 'messages.chatAdminsWithInvites', admins: [], users: [] }); }),
                exportChatInvite: () => __awaiter(void 0, void 0, void 0, function* () {
                    calls.push('create');
                    return invite('https://t.me/+created', 'Created');
                }),
                editExportedChatInvite: (_a) => __awaiter(void 0, [_a], void 0, function* ({ revoked: isRevoked }) {
                    calls.push(isRevoked ? 'revoke' : 'edit');
                    return {
                        _: 'messages.exportedChatInvite',
                        invite: isRevoked ? Object.assign(Object.assign({}, first), { pFlags: { revoked: true } }) : Object.assign(Object.assign({}, first), { title: 'Edited' }),
                        users: []
                    };
                }),
                deleteExportedChatInvite: () => __awaiter(void 0, void 0, void 0, function* () {
                    calls.push('delete');
                }),
                deleteRevokedExportedChatInvites: () => __awaiter(void 0, void 0, void 0, function* () {
                    calls.push('delete-all');
                })
            }
        });
        const controller = createChatInviteLinksController({
            payload: { chatId: 77 },
            managers
        });
        yield controller.load();
        expect(controller.getSnapshot().active.map((row) => row.title)).toEqual(['First link', 'Second link']);
        controller.setFilter('second');
        expect(controller.getVisibleRows(controller.getSnapshot().active).map((row) => row.title)).toEqual(['Second link']);
        yield controller.createInvite({ title: 'Created' });
        yield controller.editInvite(first, { title: 'Edited' });
        yield controller.revokeInvite(first);
        yield controller.deleteInvite(revoked);
        yield controller.deleteAllRevoked();
        expect(calls).toEqual(['create', 'edit', 'revoke', 'delete', 'delete-all']);
        expect(controller.getSnapshot().revoked).toEqual([]);
        controller.dispose();
    }));
    it('loads importer pages, filters them, and routes approval through the chat manager', () => __awaiter(void 0, void 0, void 0, function* () {
        const importer = {
            _: 'chatInviteImporter',
            user_id: 42,
            date: 120,
            pFlags: { requested: true }
        };
        const user = {
            _: 'user',
            id: 42,
            first_name: 'Ada',
            username: 'ada',
            pFlags: {}
        };
        const actions = [];
        const controller = createChatInviteLinkController({
            payload: {
                chatId: 77,
                chatInvite: invite('https://t.me/+requests', 'Requests', { requested: 1 })
            },
            managers: ((__m) => { mockBackend({chats: {...__m.appChatInvitesManager, ...__m.appChatsManager}}); return __m; })({
                appChatInvitesManager: {
                    getChatInviteImporters: () => __awaiter(void 0, void 0, void 0, function* () {
                        return ({
                            _: 'messages.chatInviteImporters',
                            count: 1,
                            importers: [importer],
                            users: [user]
                        });
                    })
                },
                appChatsManager: {
                    hideChatJoinRequest: (_chatId, peerId, approved) => __awaiter(void 0, void 0, void 0, function* () {
                        actions.push([peerId, approved]);
                    })
                }
            })
        });
        yield controller.load('ada');
        expect(controller.getSnapshot().rows[0]).toMatchObject({ title: 'Ada', username: 'ada', requested: true });
        expect(yield controller.toggleRequest(42, true)).toBe(true);
        expect(actions).toEqual([[42, true]]);
        expect(controller.getSnapshot().rows).toEqual([]);
        controller.dispose();
    }));
});
