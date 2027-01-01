var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { AppMessagesManager, HistoryType } from '@appManagers/appMessagesManager';
import getHistoryStorageKey from '@appManagers/utils/messages/getHistoryStorageKey';
import '@helpers/peerIdPolyfill';
describe('community message search', () => {
    test('routes through searchGlobal with a community and no folder', () => __awaiter(void 0, void 0, void 0, function* () {
        const invokeApiSingle = vi.fn().mockResolvedValue({
            _: 'messages.messages',
            messages: [],
            chats: [],
            users: []
        });
        const manager = new AppMessagesManager();
        Object.assign(manager, {
            apiManager: { invokeApiSingle },
            appChatsManager: {
                getChannelInput: (communityId) => ({
                    _: 'inputChannel',
                    channel_id: communityId,
                    access_hash: `community-${communityId}`
                })
            },
            appPeersManager: {
                getInputPeerById: () => ({ _: 'inputPeerEmpty' })
            },
            log: vi.fn(),
            saveApiResult: vi.fn()
        });
        yield manager.requestHistory({
            communityId: 200,
            folderId: 0,
            historyType: HistoryType.Chat,
            inputFilter: { _: 'inputMessagesFilterEmpty' },
            limit: 20,
            query: 'needle'
        });
        expect(invokeApiSingle).toHaveBeenCalledWith('messages.searchGlobal', expect.objectContaining({
            q: 'needle',
            folder_id: undefined,
            community: {
                _: 'inputChannel',
                channel_id: 200,
                access_hash: 'community-200'
            }
        }), { noErrorBox: true });
    }));
    test('skips peer restriction lookup only for peerless searches', () => __awaiter(void 0, void 0, void 0, function* () {
        const isPeerRestricted = vi.fn((peerId) => {
            if (!peerId) {
                throw new Error('peerId is required');
            }
            return false;
        });
        const fillHistoryStorage = vi.fn().mockResolvedValue({
            _: 'messages.messages',
            messages: [],
            chats: [],
            users: []
        });
        const manager = new AppMessagesManager();
        Object.assign(manager, {
            appPeersManager: { isPeerRestricted },
            fillHistoryStorage
        });
        const search = (peerId, communityId) => manager.getHistory({
            peerId,
            communityId,
            historyStorage: {
                _maxId: 0,
                count: 0,
                key: 'search_0_empty_0',
                type: 'search',
                history: {
                    slice: {
                        getEnds: vi.fn().mockReturnValue(0)
                    }
                },
                searchHistory: {
                    sliceMe: vi.fn().mockReturnValue(undefined)
                }
            },
            inputFilter: { _: 'inputMessagesFilterEmpty' },
            limit: 20,
            query: 'needle'
        });
        yield search();
        yield search(undefined, 200);
        expect(isPeerRestricted).not.toHaveBeenCalled();
        const peerId = 100;
        yield search(peerId);
        expect(isPeerRestricted).toHaveBeenCalledOnce();
        expect(isPeerRestricted).toHaveBeenCalledWith(peerId);
        expect(fillHistoryStorage).toHaveBeenCalledTimes(3);
    }));
    test('does not resolve chat migration for peerless community search', () => __awaiter(void 0, void 0, void 0, function* () {
        const getPeerMigratedTo = vi.fn((peerId) => {
            if (!peerId) {
                throw new Error('peerId is required');
            }
            return peerId;
        });
        const requestHistory = vi.fn().mockResolvedValue({
            _: 'messages.messages',
            messages: [],
            chats: [],
            users: []
        });
        const manager = new AppMessagesManager();
        Object.assign(manager, {
            appPeersManager: {
                getPeerMigratedTo,
                isPeerRestricted: vi.fn()
            },
            middleware: {
                get: () => () => true
            },
            mergeHistoryResult: vi.fn().mockReturnValue({
                count: 0,
                isBottomEnd: true,
                isTopEnd: true,
                slice: [],
                messages: [],
                topWasMeantToLoad: 20,
                bottomWasMeantToLoad: 0,
                topLoaded: 0,
                bottomLoaded: 0
            }),
            requestHistory
        });
        const makeHistoryStorage = () => ({
            _maxId: 0,
            count: 0,
            key: 'search_inputMessagesFilterEmpty_needle_community-200',
            type: 'search',
            history: {
                slice: {
                    getEnds: vi.fn().mockReturnValue(0)
                }
            },
            searchHistory: {
                sliceMe: vi.fn().mockReturnValue(undefined)
            }
        });
        const result = yield manager.getHistory({
            communityId: 200,
            historyStorage: makeHistoryStorage(),
            inputFilter: { _: 'inputMessagesFilterEmpty' },
            limit: 20,
            query: 'needle'
        });
        expect(getPeerMigratedTo).not.toHaveBeenCalled();
        expect(requestHistory).toHaveBeenCalledWith(expect.objectContaining({
            peerId: undefined,
            communityId: 200
        }));
        expect(result).toMatchObject({
            count: 0,
            history: [],
            messages: []
        });
        const peerId = 100;
        yield manager.getHistory({
            peerId,
            historyStorage: makeHistoryStorage(),
            inputFilter: { _: 'inputMessagesFilterEmpty' },
            limit: 20,
            query: 'needle'
        });
        expect(getPeerMigratedTo).toHaveBeenCalledOnce();
        expect(getPeerMigratedTo).toHaveBeenCalledWith(peerId);
    }));
    test('separates community searches in the history storage key', () => {
        const common = {
            type: 'search',
            inputFilter: { _: 'inputMessagesFilterEmpty' },
            query: 'needle'
        };
        expect(getHistoryStorageKey(Object.assign(Object.assign({}, common), { communityId: 200 })))
            .not.toBe(getHistoryStorageKey(Object.assign(Object.assign({}, common), { communityId: 201 })));
    });
});
