var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { canSaveEditChat, createEditChatController } from '@components/vueTabs/editChatModel';
import {mockBackend} from '@/tests/helpers/mockBackend';
function chat() {
    return {
        _: 'channel',
        id: 77,
        title: 'Old title',
        pFlags: { broadcast: true, creator: true },
        usernames: []
    };
}
function full() {
    return {
        _: 'channelFull',
        id: 77,
        about: 'Old about',
        pFlags: {}
    };
}
describe('editChatModel', () => {
    it('only enables saving when editable fields changed and remain valid', () => {
        const base = { chat: chat(), chatFull: full(), title: 'Old title', about: 'Old about', isSaving: false };
        expect(canSaveEditChat(base)).toBe(false);
        expect(canSaveEditChat(Object.assign(Object.assign({}, base), { title: 'New title' }))).toBe(true);
        expect(canSaveEditChat(Object.assign(Object.assign({}, base), { title: '  ' }))).toBe(false);
    });
    it('loads the chat, saves title/about through managers, and toggles channel settings', () => __awaiter(void 0, void 0, void 0, function* () {
        const calls = [];
        const controller = createEditChatController({
            payload: { chatId: 77 },
            managers: ((__m) => { mockBackend({chats: {...__m.appChatsManager}, profile: {...__m.appProfileManager}}); return __m; })({
                appChatsManager: {
                    getChat: () => __awaiter(void 0, void 0, void 0, function* () { return chat(); }),
                    editTitle: (_chatId, value) => __awaiter(void 0, void 0, void 0, function* () { return calls.push(['title', _chatId, value]); }),
                    editAbout: (_chatId, value) => __awaiter(void 0, void 0, void 0, function* () { return calls.push(['about', _chatId, value]); }),
                    isBroadcast: () => __awaiter(void 0, void 0, void 0, function* () { return true; }),
                    toggleForum: (_chatId, value) => __awaiter(void 0, void 0, void 0, function* () { return calls.push(['forum', _chatId, value]); }),
                    toggleAutotranslation: (_chatId, value) => __awaiter(void 0, void 0, void 0, function* () { return calls.push(['translation', _chatId, value]); }),
                    toggleSignatures: (_chatId, value, profiles) => __awaiter(void 0, void 0, void 0, function* () { return calls.push(['signatures', _chatId, value, profiles]); }),
                    togglePreHistoryHidden: (_chatId, value) => __awaiter(void 0, void 0, void 0, function* () { return calls.push(['history', _chatId, value]); })
                },
                appProfileManager: { getChatFull: () => __awaiter(void 0, void 0, void 0, function* () { return full(); }) }
            })
        });
        yield controller.load();
        controller.setTitle('New title');
        controller.setAbout('New about');
        expect(yield controller.save()).toBe(true);
        yield controller.toggleAutotranslation(true);
        yield controller.toggleSignatures(true, true);
        expect(calls).toEqual([
            ['title', 77, 'New title'],
            ['about', 77, 'New about'],
            ['translation', 77, true],
            ['signatures', 77, true, true]
        ]);
        controller.dispose();
    }));
});
