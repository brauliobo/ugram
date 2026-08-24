import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
import ContinueLastTopicReplyMarkupContent from '@components/chat/bubbleParts/continueLastTopicReplyMarkup/content';
export default function addContinueLastTopicReplyMarkup({ chat, message, bubble, contentWrapper }) {
    if (!chat.isBotforum || chat.threadId)
        return;
    const container = new ContinueLastTopicReplyMarkupContent;
    container.HotReloadGuard = SolidJSHotReloadGuardProvider;
    container.feedProps({ message, chat, bubble, visible: false });
    const addons = bubble;
    addons.continueLastTopicReplyMarkup = container;
    contentWrapper.append(container);
}
