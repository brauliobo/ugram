import parseEntities from '@lib/richTextProcessor/parseEntities';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
export default function wrapEmojiText(text, isDraft = false, entities) {
    if(!text)
        return wrapRichText('');
    if(entities === undefined || entities === null)
        entities = parseEntities(text).filter((entity) => entity._ === 'messageEntityEmoji');
    return wrapRichText(text, { entities, wrappingDraft: isDraft });
}
export function wrapEmojiTextWithEntities(obj, isDraft = false) {
    return wrapEmojiText(obj.text, isDraft, obj.entities);
}
export function EmojiTextTsx(props) {
    const span = document.createElement('span');
    const render = () => {
        span.replaceChildren(wrapEmojiText(props.text, props.isDraft, props.entities));
    };
    render();
    return span;
}
