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
    it('loads the chat, saves title/about through backend services, and toggles channel settings', async() => {
        const calls = [];
        mockBackend({
            chats: {
                getChat: async() => chat(),
                editTitle: async(_chatId, value) => calls.push(['title', _chatId, value]),
                editAbout: async(_chatId, value) => calls.push(['about', _chatId, value]),
                isBroadcast: async() => true,
                toggleForum: async(_chatId, value) => calls.push(['forum', _chatId, value]),
                toggleAutotranslation: async(_chatId, value) => calls.push(['translation', _chatId, value]),
                toggleSignatures: async(_chatId, value, profiles) => calls.push(['signatures', _chatId, value, profiles]),
                togglePreHistoryHidden: async(_chatId, value) => calls.push(['history', _chatId, value])
            },
            profile: {getChatFull: async() => full()}
        });
        const controller = createEditChatController({
            payload: {chatId: 77}
        });
        await controller.load();
        controller.setTitle('New title');
        controller.setAbout('New about');
        expect(await controller.save()).toBe(true);
        await controller.toggleAutotranslation(true);
        await controller.toggleSignatures(true, true);
        expect(calls).toEqual([
            ['title', 77, 'New title'],
            ['about', 77, 'New about'],
            ['translation', 77, true],
            ['signatures', 77, true, true]
        ]);
        controller.dispose();
    });
});
