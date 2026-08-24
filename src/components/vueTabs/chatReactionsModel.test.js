var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createChatReactionsController, getInitialChatReactions } from '@components/vueTabs/chatReactionsModel';
function available(reaction) {
    return { reaction, title: reaction, pFlags: {} };
}
describe('chatReactionsModel', () => {
    it('normalizes community defaults and tracks selected emoji', () => {
        expect(getInitialChatReactions({ _: 'communityFull' })).toEqual({ _: 'chatReactionsNone' });
        const controller = createChatReactionsController({ _: 'chatReactionsSome', reactions: [{ _: 'reactionEmoji', emoticon: '👍' }] }, [available('👍'), available('🔥')], false, vi.fn());
        expect(controller.getSelectedEmoticons()).toEqual(new Set(['👍']));
        controller.toggleEmoticon('🔥', true);
        expect(controller.getSelectedEmoticons()).toEqual(new Set(['👍', '🔥']));
        expect(controller.hasChanges()).toBe(true);
    });
    it('supports broadcast enable/disable and saves only changed state', () => __awaiter(void 0, void 0, void 0, function* () {
        const saves = [];
        const controller = createChatReactionsController({ _: 'chatReactionsNone' }, [available('👍'), available('🔥')], true, (reactions) => saves.push(reactions));
        expect(yield controller.save()).toBe(false);
        controller.setBroadcastEnabled(true);
        expect(controller.getSelectedEmoticons()).toEqual(new Set(['👍', '🔥']));
        expect(yield controller.save()).toBe(true);
        expect(saves[0]).toMatchObject({ _: 'chatReactionsSome' });
        controller.setBroadcastEnabled(false);
        yield controller.save();
        expect(saves[1]).toEqual({ _: 'chatReactionsNone' });
    }));
});
