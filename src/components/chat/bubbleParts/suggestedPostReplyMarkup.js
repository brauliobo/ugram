import backend from '@backend';

export function canHaveSuggestedPostReplyMarkup(message) {
    return !message.reply_markup && !!message.suggested_post && !backend.model.message.isSuggestedPostAccepted(message.suggested_post) && !backend.model.message.isSuggestedPostRejected(message.suggested_post);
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
