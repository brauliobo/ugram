import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import wrapTextWithEntities from '@lib/richTextProcessor/wrapTextWithEntities';
export default function wrapFolderTitle(text, middleware, noWait, { textColor = 'primary-text-color' } = {}) {
    const loadPromises = [];
    text = wrapTextWithEntities(text);
    const wrapped = wrapRichText(text.text, { entities: text.entities, middleware, loadPromises, textColor });
    if (noWait) {
        return wrapped;
    }
    return Promise.all(loadPromises).then(() => wrapped);
}
