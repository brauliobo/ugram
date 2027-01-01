import backend from '@backend';

export function canHaveSuggestedPostReplyMarkup(message) {
    const msgModel = backend.model.message;
    return !msgModel.replyMarkup(message) && !!msgModel.suggestedPost(message) && !msgModel.isSuggestedPostAccepted(message) && !msgModel.isSuggestedPostRejected(message);
}
export default async function addSuggestedPostReplyMarkup({ chat, message, bubble, contentWrapper }) {
    if (!canHaveSuggestedPostReplyMarkup(message))
        return;
    const { default: SuggestedPostReplyMarkupContent } = await import('./suggestedPostReplyMarkupContent');
    const container = new SuggestedPostReplyMarkupContent;
    container.feedProps({ message, chat });
    bubble.classList.add('with-reply-markup');
    contentWrapper.append(container);
}
