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
function importersResult(items, users) {
    return {
        total: items.length,
        items,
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
        const getImporters = vi.fn((options) => __awaiter(void 0, void 0, void 0, function* () {
            calls.push(options);
            return pages[calls.length - 1];
        }));
        mockBackend({
            chats: {
                isBroadcast: async() => false
            },
            invites: {
                getImporters,
                reviewJoinRequest: async() => {}
            }
        });
        const controller = createChatRequestsController({chatId: 77});
        yield controller.load();
        yield controller.loadMore();
        expect(calls).toEqual([
            {
                peerId: 77..toPeerId(true),
                limit: 50,
                offsetDate: undefined,
                offsetPeerId: undefined,
                query: '',
                requested: true
            },
            {
                peerId: 77..toPeerId(true),
                limit: 50,
                offsetDate: -29,
                offsetPeerId: 150,
                query: '',
                requested: true
            }
        ]);
        expect(controller.getSnapshot().rows[0].title).toBe('Ada');
        expect(controller.getSnapshot().rows[50].title).toBe('Grace');
    }));
    it('filters by query, approves and dismisses requests, and counts changes', () => __awaiter(void 0, void 0, void 0, function* () {
        const actions = [];
        const getImporters = vi.fn((_a) => __awaiter(void 0, [_a], void 0, function* ({ query }) {
            return importersResult([importer(query ? 102 : 101, 20)], [user(query ? 102 : 101, query ? 'Grace' : 'Ada', query ? 'grace' : 'ada')]);
        }));
        const navigate = vi.fn();
        mockBackend({
            chats: {
                isBroadcast: async() => true
            },
            invites: {
                getImporters,
                reviewJoinRequest: async({userPeerId, approved}) => {
                    actions.push([userPeerId, approved]);
                }
            }
        });
        const controller = createChatRequestsController({chatId: 77});
        yield controller.load('Grace');
        expect(controller.getSnapshot().rows[0]).toMatchObject({ title: 'Grace', username: 'grace' });
        expect(yield controller.toggleRequest(102, true)).toBe(true);
        expect(controller.getChangedLength()).toBe(1);
        expect(actions).toEqual([[102, true]]);
        expect(yield controller.toggleRequest(102, false)).toBe(false);
        expect(navigate).not.toHaveBeenCalled();
    }));
    it('does not call backend services after disposal', async() => {
        const getImporters = vi.fn();
        mockBackend({
            chats: {
                isBroadcast: async() => false
            },
            invites: {
                getImporters,
                reviewJoinRequest: async() => {}
            }
        });
        const controller = createChatRequestsController({chatId: 77});
        controller.dispose();
        expect(await controller.load()).toBe(false);
        expect(getImporters).not.toHaveBeenCalled();
    });
});
