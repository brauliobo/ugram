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
import { createChatRequestsController } from '@components/vueTabs/chatRequestsModel';
import {mockBackend} from '@/tests/helpers/mockBackend';
function importer(userId, date) {
    return {
        _: 'chatInviteImporter',
        user_id: userId,
        date,
        pFlags: { requested: true }
    };
}
function user(id, firstName, username) {
    return {
        _: 'user',
        id,
        access_hash: 1,
        first_name: firstName,
        username,
        pFlags: {}
    };
}
function importersResult(importers, users) {
    return {
        _: 'messages.chatInviteImporters',
        count: importers.length,
        importers,
        users
    };
}
describe('chatRequestsModel', () => {
    it('loads requested members through the manager and paginates from the last importer', () => __awaiter(void 0, void 0, void 0, function* () {
        const calls = [];
        const pages = [
            importersResult(Array.from({ length: 50 }, (_, index) => importer(index + 101, 20 - index)), [user(101, 'Ada', 'ada')]),
            importersResult([importer(102, 10)], [user(102, 'Grace', 'grace')])
        ];
        const getChatInviteImporters = vi.fn((options) => __awaiter(void 0, void 0, void 0, function* () {
            calls.push(options);
            return pages[calls.length - 1];
        }));
        const controller = createChatRequestsController({
            chatId: 77,
            managers: ((__m) => { mockBackend({chats: {...__m.appChatInvitesManager, ...__m.appChatsManager}}); return __m; })({
                appChatInvitesManager: { getChatInviteImporters },
                appChatsManager: {
                    isBroadcast: () => __awaiter(void 0, void 0, void 0, function* () { return false; }),
                    hideChatJoinRequest: () => __awaiter(void 0, void 0, void 0, function* () { })
                }
            })
        });
        yield controller.load();
        yield controller.loadMore();
        expect(calls).toEqual([
            {
                chatId: 77,
                limit: 50,
                offsetDate: undefined,
                offsetUserId: undefined,
                q: '',
                requested: true
            },
            {
                chatId: 77,
                limit: 50,
                offsetDate: -29,
                offsetUserId: 150,
                q: '',
                requested: true
            }
        ]);
        expect(controller.getSnapshot().rows[0].title).toBe('Ada');
        expect(controller.getSnapshot().rows[50].title).toBe('Grace');
    }));
    it('filters by query, approves and dismisses requests, and counts changes', () => __awaiter(void 0, void 0, void 0, function* () {
        const actions = [];
        const getChatInviteImporters = vi.fn((_a) => __awaiter(void 0, [_a], void 0, function* ({ q }) {
            return importersResult([importer(q ? 102 : 101, 20)], [user(q ? 102 : 101, q ? 'Grace' : 'Ada', q ? 'grace' : 'ada')]);
        }));
        const navigate = vi.fn();
        const controller = createChatRequestsController({
            chatId: 77,
            managers: ((__m) => { mockBackend({chats: {...__m.appChatInvitesManager, ...__m.appChatsManager}}); return __m; })({
                appChatInvitesManager: { getChatInviteImporters },
                appChatsManager: {
                    isBroadcast: () => __awaiter(void 0, void 0, void 0, function* () { return true; }),
                    hideChatJoinRequest: (_chatId, userId, approved) => __awaiter(void 0, void 0, void 0, function* () {
                        actions.push([userId, approved]);
                    })
                }
            })
        });
        yield controller.load('Grace');
        expect(controller.getSnapshot().rows[0]).toMatchObject({ title: 'Grace', username: 'grace' });
        expect(yield controller.toggleRequest(102, true)).toBe(true);
        expect(controller.getChangedLength()).toBe(1);
        expect(actions).toEqual([[102, true]]);
        expect(yield controller.toggleRequest(102, false)).toBe(false);
        expect(navigate).not.toHaveBeenCalled();
    }));
    it('does not call managers after disposal', () => __awaiter(void 0, void 0, void 0, function* () {
        const getChatInviteImporters = vi.fn();
        const controller = createChatRequestsController({
            chatId: 77,
            managers: ((__m) => { mockBackend({chats: {...__m.appChatInvitesManager, ...__m.appChatsManager}}); return __m; })({
                appChatInvitesManager: { getChatInviteImporters },
                appChatsManager: {
                    isBroadcast: () => __awaiter(void 0, void 0, void 0, function* () { return false; }),
                    hideChatJoinRequest: () => __awaiter(void 0, void 0, void 0, function* () { })
                }
            })
        });
        controller.dispose();
        expect(yield controller.load()).toBe(false);
        expect(getChatInviteImporters).not.toHaveBeenCalled();
    }));
});
