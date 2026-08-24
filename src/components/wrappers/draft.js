import mergeEntities from '@lib/richTextProcessor/mergeEntities';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import wrapDraftText from '@lib/richTextProcessor/wrapDraftText';
export default function wrapDraft(draft, options) {
    const myEntities = parseEntities(draft.message);
    const apiEntities = draft.entities || [];
    const totalEntities = mergeEntities(apiEntities, myEntities); // ! only in this order, otherwise bold and emoji formatting won't work
    return wrapDraftText(draft.message, Object.assign(Object.assign({}, options), { entities: totalEntities }));
}
