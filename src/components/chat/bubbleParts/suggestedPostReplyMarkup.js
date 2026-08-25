export function canHaveSuggestedPostReplyMarkup(message) {
    return !message.reply_markup && !!message.suggested_post && !message.suggested_post.pFlags.accepted && !message.suggested_post.pFlags.rejected;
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
