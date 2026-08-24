import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import documentFragmentToHTML from '@helpers/dom/documentFragmentToHTML';
export default function prepareTextWithEntitiesForCopying(textWithEntities, meta) {
    if (!Array.isArray(textWithEntities)) {
        textWithEntities = [textWithEntities];
    }
    const htmlParts = textWithEntities.map(({ text, entities }) => {
        const wrapped = wrapRichText(text, {
            entities,
            wrappingDraft: true
        });
        return documentFragmentToHTML(wrapped);
    });
    const parts = textWithEntities.map(({ text }) => {
        return text;
    });
    const prepare = (smth) => {
        return smth.map((str, idx) => {
            return (meta === null || meta === void 0 ? void 0 : meta[idx]) ? meta[idx] + '\n' + str : str;
        }).join('\n\n');
    };
    return {
        text: prepare(parts),
        html: prepare(htmlParts)
    };
}
