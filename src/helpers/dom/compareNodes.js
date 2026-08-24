import clamp from '@helpers/number/clamp';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import whichChild from '@helpers/dom/whichChild';
export default function compareNodes(node1, node1Offset, node2, node2Offset) {
    let diff;
    if (node1 === node2) {
        diff = node1Offset - node2Offset;
    }
    else if (node1.parentElement === node2.parentElement) {
        diff = whichChild(node1, true) - whichChild(node2, true);
    }
    else {
        const parents = [];
        let parentElement = node1.parentElement;
        do {
            parents.push(parentElement);
        } while (parentElement = parentElement.parentElement);
        parentElement = node2.parentElement;
        do {
            if (parents.includes(parentElement)) {
                break;
            }
        } while (parentElement = parentElement.parentElement);
        const commonAncestorContainer = parentElement;
        // const range = document.createRange();
        // range.setStart(node1, 0);
        // range.setEnd(node2, node2.textContent.length);
        // const {commonAncestorContainer} = range;
        node1 = findUpAsChild(node1, commonAncestorContainer);
        node2 = findUpAsChild(node2, commonAncestorContainer);
        diff = whichChild(node1, true) - whichChild(node2, true);
    }
    return clamp(diff, -1, 1);
}
window.compareNodes = compareNodes;
