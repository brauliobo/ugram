import wrapRichText from '@lib/richTextProcessor/wrapRichText';
export default function wrapCustomEmoji({docIds, loadPromises, middleware, lazyLoadQueue, customEmojiSize, animationGroup, textColor, onlyThumb}) {
    const text = ' '.repeat(docIds.length);
    const entities = [];
    docIds.forEach((docId, idx) => {
        entities.push({
            _: 'messageEntityCustomEmoji',
            offset: idx,
            length: 1,
            document_id: docId
        });
    });
    const wrapped = wrapRichText(text, {
        entities,
        loadPromises,
        animationGroup,
        customEmojiSize,
        middleware,
        lazyLoadQueue,
        textColor,
        onlyThumb
    });
    return wrapped;
}
export function wrapCustomEmojiAwaited(options) {
    var _a;
    const loadPromises = (_a = options.loadPromises) !== null && _a !== void 0 ? _a : (options.loadPromises = []);
    const wrapped = wrapCustomEmoji(options);
    return Promise.all(loadPromises).then(() => wrapped);
}
