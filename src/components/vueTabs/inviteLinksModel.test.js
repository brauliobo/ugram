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
    it('filters and preserves create, edit, revoke, and delete actions through backend services', async() => {
        const first = invite('https://t.me/+first', 'First link');
        const second = invite('https://t.me/+second', 'Second link');
        const revoked = invite('https://t.me/+revoked', 'Revoked link', { pFlags: { revoked: true } });
        const calls = [];
        mockBackend({
            chats: {
                getChat: async() => chat(),
                getExportedChatInvites: async({ revoked: isRevoked }) => ({
                    _: 'messages.exportedChatInvites',
                    count: isRevoked ? 1 : 2,
                    invites: isRevoked ? [revoked] : [first, second],
                    users: []
                }),
                getAdminsWithInvites: async() => ({ _: 'messages.chatAdminsWithInvites', admins: [], users: [] }),
                exportChatInvite: async() => {
                    calls.push('create');
                    return invite('https://t.me/+created', 'Created');
                },
                editExportedChatInvite: async({ revoked: isRevoked }) => {
                    calls.push(isRevoked ? 'revoke' : 'edit');
                    return {
                        _: 'messages.exportedChatInvite',
                        invite: isRevoked ? { ...first, pFlags: { revoked: true } } : { ...first, title: 'Edited' },
                        users: []
                    };
                },
                deleteExportedChatInvite: async() => {
                    calls.push('delete');
                },
                deleteRevokedExportedChatInvites: async() => {
                    calls.push('delete-all');
                }
            },
            profile: { getChatFull: async() => full() }
        });
        const controller = createChatInviteLinksController({
            payload: { chatId: 77 }
        });
        await controller.load();
        expect(controller.getSnapshot().active.map((row) => row.title)).toEqual(['First link', 'Second link']);
        controller.setFilter('second');
        expect(controller.getVisibleRows(controller.getSnapshot().active).map((row) => row.title)).toEqual(['Second link']);
        await controller.createInvite({ title: 'Created' });
        await controller.editInvite(first, { title: 'Edited' });
        await controller.revokeInvite(first);
        await controller.deleteInvite(revoked);
        await controller.deleteAllRevoked();
        expect(calls).toEqual(['create', 'edit', 'revoke', 'delete', 'delete-all']);
        expect(controller.getSnapshot().revoked).toEqual([]);
        controller.dispose();
    });
    it('loads importer pages, filters them, and routes approval through the chats service', async() => {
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
        mockBackend({
            chats: {
                getChatInviteImporters: async() => ({
                    _: 'messages.chatInviteImporters',
                    count: 1,
                    importers: [importer],
                    users: [user]
                }),
                hideChatJoinRequest: async(_chatId, peerId, approved) => {
                    actions.push([peerId, approved]);
                }
            }
        });
        const controller = createChatInviteLinkController({
            payload: {
                chatId: 77,
                chatInvite: invite('https://t.me/+requests', 'Requests', { requested: 1 })
            }
        });
        await controller.load('ada');
        expect(controller.getSnapshot().rows[0]).toMatchObject({ title: 'Ada', username: 'ada', requested: true });
        expect(await controller.toggleRequest(42, true)).toBe(true);
        expect(actions).toEqual([[42, true]]);
        expect(controller.getSnapshot().rows).toEqual([]);
        controller.dispose();
    });
});
