var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createGroupStickersController, extractStickerSetShortName } from '@components/vueTabs/groupStickersModel';
import {mockBackend} from '@/tests/helpers/mockBackend';
function eventSource() {
    const listeners = new Map();
    return {
        addEventListener(name, listener) {
            listeners.set(name, listener);
        },
        removeEventListener(name, listener) {
            if (listeners.get(name) === listener)
                listeners.delete(name);
        },
        dispatch(name, value) {
            var _a;
            (_a = listeners.get(name)) === null || _a === void 0 ? void 0 : _a(value);
        }
    };
}
function stickerSet(id, emojis = false, shortName = `pack_${id}`) {
    return {
        _: 'stickerSet',
        id,
        access_hash: 1,
        title: `Pack ${id}`,
        short_name: shortName,
        count: 3,
        hash: 1,
        pFlags: emojis ? { emojis: true } : {}
    };
}
function channel(level) {
    return {
        _: 'channel',
        id: 10,
        access_hash: 1,
        title: 'Group',
        date: 1,
        pFlags: { megagroup: true },
        level
    };
}
function chatFull(set) {
    return {
        _: 'channelFull',
        id: 10,
        about: '',
        participants_count: 1,
        admins_count: 1,
        kicked_count: 0,
        banned_count: 0,
        online_count: 0,
        read_inbox_max_id: 0,
        read_outbox_max_id: 0,
        unread_count: 0,
        exported_invite: undefined,
        bot_info: [],
        migrated_from_chat_id: undefined,
        migrated_from_max_id: undefined,
        stickerset: set,
        emojiset: set
    };
}
function managers(overrides = {}) {
    const set = stickerSet(1);
    return Object.assign(((__m) => { mockBackend({chats: {...__m.appChatsManager}, profile: {...__m.appProfileManager}, stickers: {...__m.appStickersManager}}); return __m; })({ appChatsManager: Object.assign({ getChat: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return channel(4); })), setGroupStickerSet: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; })) }, overrides.appChatsManager), appProfileManager: Object.assign({ getChatFull: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return chatFull(set); })) }, overrides.appProfileManager), appStickersManager: Object.assign({ getAllStickers: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return ({ _: 'messages.allStickers', hash: 1, sets: [set] }); })), getEmojiStickers: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return ({ _: 'messages.allStickers', hash: 1, sets: [stickerSet(2, true)] }); })), getStickerSet: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return ({ set }); })) }, overrides.appStickersManager), getAppConfig: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return ({ group_emoji_stickers_level_min: 5 }); })) }), overrides);
}
describe('groupStickersModel', () => {
    it('extracts sticker and emoji links as well as short names', () => {
        expect(extractStickerSetShortName(' https://t.me/addstickers/cats ')).toBe('cats');
        expect(extractStickerSetShortName('https://t.me/addemoji/faces')).toBe('faces');
        expect(extractStickerSetShortName('@animals_1')).toBe('animals_1');
        expect(extractStickerSetShortName('not a pack')).toBe('');
    });
    it('loads the mode-specific pack collection and filters mismatched search results', () => __awaiter(void 0, void 0, void 0, function* () {
        vi.useFakeTimers();
        const emojiSet = stickerSet(2, true, 'faces');
        const source = eventSource();
        const stickerManagers = managers();
        const emojiManagers = managers(((__m) => { mockBackend({stickers: {...__m.appStickersManager}}); return __m; })({
            appStickersManager: Object.assign(Object.assign({}, stickerManagers.appStickersManager), { getEmojiStickers: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return ({ _: 'messages.allStickers', hash: 1, sets: [emojiSet] }); })), getStickerSet: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return ({ set: stickerSet(3, false, 'faces') }); })) })
        }));
        const controller = createGroupStickersController({
            payload: { chatId: 10, isEmoji: true },
            managers: emojiManagers,
            eventSource: source
        });
        yield controller.load();
        expect(emojiManagers.appStickersManager.getEmojiStickers).toHaveBeenCalledOnce();
        expect(emojiManagers.appStickersManager.getAllStickers).not.toHaveBeenCalled();
        expect(controller.getSnapshot().sets).toEqual([emojiSet]);
        controller.setQuery('faces');
        yield vi.advanceTimersByTimeAsync(300);
        expect(controller.getSnapshot()).toMatchObject({ searchFinished: true, foundSet: undefined });
        controller.dispose();
        vi.useRealTimers();
    }));
    it('tracks live manager state and gates emoji packs by the current group level', () => __awaiter(void 0, void 0, void 0, function* () {
        const source = eventSource();
        let currentChat = channel(3);
        let currentFull = chatFull(stickerSet(1, true));
        const applied = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }));
        const controller = createGroupStickersController({
            payload: { chatId: 10, isEmoji: true },
            eventSource: source,
            managers: managers(((__m) => { mockBackend({chats: {...__m.appChatsManager}, profile: {...__m.appProfileManager}}); return __m; })({
                appChatsManager: {
                    getChat: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return currentChat; })),
                    setGroupStickerSet: applied
                },
                appProfileManager: {
                    getChatFull: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return currentFull; }))
                }
            }))
        });
        yield controller.load();
        const nextSet = stickerSet(9, true, 'new_faces');
        expect(yield controller.applySet(nextSet)).toBe('level-required');
        expect(applied).not.toHaveBeenCalled();
        currentChat = channel(6);
        currentFull = chatFull(nextSet);
        source.dispatch('chat_update', 10);
        source.dispatch('chat_full_update', 10);
        yield Promise.resolve();
        yield Promise.resolve();
        expect(controller.getSnapshot().chat).toBe(currentChat);
        expect(controller.getSnapshot().currentSet).toBe(nextSet);
        expect(yield controller.applySet(undefined)).toBe('applied');
        expect(applied).toHaveBeenCalledWith(10, undefined, true);
        controller.dispose();
        source.dispatch('chat_update', 10);
        expect(controller.getSnapshot().chat).toBe(currentChat);
    }));
    it('preserves ready state during background reload and reload errors', async() => {
        let resolveReload;
        let rejectReload;
        let getChatCalls = 0;
        const controller = createGroupStickersController({
            payload: {chatId: 10, isEmoji: false},
            managers: managers(((__m) => { mockBackend({chats: {...__m.appChatsManager}}); return __m; })({
                appChatsManager: {
                    getChat: vi.fn(() => {
                        getChatCalls++;
                        if(getChatCalls === 1) return Promise.resolve(channel(4));
                        if(getChatCalls === 2) {
                            return new Promise((resolve) => {
                                resolveReload = () => resolve(channel(5));
                            });
                        }
                        return new Promise((_, reject) => {
                            rejectReload = () => reject(new Error('reload failed'));
                        });
                    })
                }
            }))
        });
        expect(await controller.load()).toBe(true);
        expect(controller.getSnapshot()).toMatchObject({status: 'ready', isLoading: false});

        const reloadPromise = controller.load();
        expect(controller.getSnapshot()).toMatchObject({status: 'ready', isLoading: false});
        resolveReload();
        expect(await reloadPromise).toBe(true);
        expect(controller.getSnapshot().chat.level).toBe(5);

        const failingReload = controller.load();
        rejectReload();
        expect(await failingReload).toBe(false);
        expect(controller.getSnapshot()).toMatchObject({status: 'ready', isLoading: false});
        expect(controller.getSnapshot().error).toBeInstanceOf(Error);
        controller.dispose();
    });
});
