import { createEffect } from 'solid-js';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
export default function wrapEmojiText(text, isDraft = false, entities) {
    if (!text)
        return wrapRichText('');
    entities !== null && entities !== void 0 ? entities : (entities = parseEntities(text).filter((e) => e._ === 'messageEntityEmoji'));
    return wrapRichText(text, { entities, wrappingDraft: isDraft });
}
export function wrapEmojiTextWithEntities(obj, isDraft = false) {
    return wrapEmojiText(obj.text, isDraft, obj.entities);
}
export function EmojiTextTsx(props) {
    const span = document.createElement('span');
    createEffect(() => {
        span.replaceChildren(wrapEmojiText(props.text, props.isDraft, props.entities));
    });
    return span;
}
