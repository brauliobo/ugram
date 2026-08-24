import rootScope from '@lib/rootScope';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
export default function wrapDraftText(text, options = {}) {
    if (!text) {
        return wrapRichText('');
    }
    let entities = options.entities;
    if (entities && !rootScope.premium && options.wrappingForPeerId !== rootScope.myId) {
        entities = entities.filter((entity) => entity._ !== 'messageEntityCustomEmoji');
    }
    const fragment = wrapRichText(text, Object.assign(Object.assign({}, options), { entities, noLinks: true, wrappingDraft: true, passEntities: {
            messageEntityTextUrl: true,
            messageEntityMentionName: true
        } }));
    return fragment;
}
