var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
export function canHaveSuggestedPostReplyMarkup(message) {
    return !message.reply_markup && !!message.suggested_post && !message.suggested_post.pFlags.accepted && !message.suggested_post.pFlags.rejected;
}
export default function addSuggestedPostReplyMarkup({ chat, message, bubble, contentWrapper }) {
    if (!canHaveSuggestedPostReplyMarkup(message))
        return;
    return (() => __awaiter(this, void 0, void 0, function* () {
        const { default: SuggestedPostReplyMarkupContent } = yield import('./suggestedPostReplyMarkupContent');
        const container = new SuggestedPostReplyMarkupContent;
        container.HotReloadGuard = SolidJSHotReloadGuardProvider;
        container.feedProps({ message, chat });
        bubble.classList.add('with-reply-markup');
        contentWrapper.append(container);
    }))();
}
