var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEditTopicController, validateEditTopicDraft } from '@components/vueTabs/editTopicModel';
describe('editTopicModel', () => {
    it('validates title length and detects changed topic fields', () => {
        const original = {
            _: 'forumTopic',
            id: 3,
            title: 'Announcements',
            icon_color: 0x6fb9f0,
            icon_emoji_id: 1,
            pFlags: { hidden: false }
        };
        expect(validateEditTopicDraft({ title: '', iconColor: original.icon_color, iconEmojiId: 1, hidden: true }, original).canSave).toBe(false);
        expect(validateEditTopicDraft({ title: 'Announcements', iconColor: original.icon_color, iconEmojiId: 1, hidden: false }, original).canSave).toBe(true);
        expect(validateEditTopicDraft({ title: 'a'.repeat(71), iconColor: 1 }, undefined).titleValid).toBe(false);
    });
    it('creates a topic, closes the tab, and opens the new thread', () => __awaiter(void 0, void 0, void 0, function* () {
        const createForumTopic = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return 19; }));
        const close = vi.fn();
        const openTopic = vi.fn();
        const controller = createEditTopicController({
            managers: {
                messagesManager: { createForumTopic, editForumTopic: vi.fn() },
                dialogsStorage: { getForumTopic: vi.fn() }
            },
            payload: { peerId: 11 },
            close,
            navigation: { openTopic }
        });
        expect(yield controller.save({ title: 'General', iconColor: 1 })).toBe(true);
        expect(createForumTopic).toHaveBeenCalledWith({ peerId: 11, iconColor: 1, iconEmojiId: undefined, title: 'General' });
        expect(close).toHaveBeenCalledOnce();
        expect(openTopic).toHaveBeenCalledWith(11, 19);
    }));
});
