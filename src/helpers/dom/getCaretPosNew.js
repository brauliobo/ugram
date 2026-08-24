import findUpAsChild from '@helpers/dom/findUpAsChild';
export default function getCaretPosNew(input, anchor) {
    const selection = input.ownerDocument.defaultView.getSelection();
    // let {focusNode: node, focusOffset: offset} = selection;
    const node = selection[anchor ? 'anchorNode' : 'focusNode'];
    const offset = selection[anchor ? 'anchorOffset' : 'focusOffset'];
    if (!findUpAsChild(node, input) && node !== input) {
        return { selection };
    }
    return Object.assign(Object.assign({}, getCaretPosF(input, node, offset)), { selection });
}
export function getCaretPosF(input, node, offset) {
    if (node === input) {
        const childNodes = input.childNodes;
        const childNodesLength = childNodes.length;
        if (childNodesLength && offset >= childNodesLength) {
            node = childNodes[childNodesLength - 1];
            offset = (node.textContent || node.alt || '').length;
        }
        else {
            node = childNodes[offset];
            offset = 0;
        }
    }
    return { node: node, offset };
}
