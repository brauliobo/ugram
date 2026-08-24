import filterUnique from '@helpers/array/filterUnique';
import { getAppWindow } from '@helpers/appWindow';
import { markdownTags } from '@helpers/dom/getRichElementValue';
export default function getMarkupInSelection(types, ignoreNoContentEditable) {
    const result = {};
    types.forEach((tag) => result[tag] = { elements: [], fully: false, partly: false, textLength: 0 });
    const selection = getAppWindow().getSelection();
    if (selection.isCollapsed) {
        return result;
    }
    const range = selection.getRangeAt(0);
    const commonAncestor = range.commonAncestorContainer;
    const root = commonAncestor.nodeType === commonAncestor.ELEMENT_NODE ?
        commonAncestor :
        commonAncestor.parentElement;
    let contentEditable = root.closest('[contenteditable="true"]');
    if (!contentEditable) {
        if (ignoreNoContentEditable) {
            contentEditable = root;
        }
        else {
            return result;
        }
    }
    const treeWalker = document.createTreeWalker(contentEditable, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: (node) => range.intersectsNode(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
    let nodes = 0, node, textLength = 0;
    while (node = treeWalker.nextNode()) {
        ++nodes;
        const element = node.nodeType === node.ELEMENT_NODE ? node : node.parentElement;
        let value = node.nodeValue;
        if (!value) {
            const alt = element.dataset.stickerEmoji || element.alt;
            value = alt;
        }
        const valueLength = (value === null || value === void 0 ? void 0 : value.length) || 0;
        textLength += valueLength;
        for (const type of types) {
            const tag = markdownTags[type];
            const matches = element.closest(tag.match);
            if (matches) {
                result[type].elements.push(element);
                result[type].textLength += valueLength;
            }
        }
    }
    for (const type of types) {
        const item = result[type];
        if (!item.elements.length) {
            continue;
        }
        item.elements = filterUnique(item.elements);
        item.fully = item.textLength >= textLength;
        item.partly = !!item.elements.length;
    }
    return result;
}
