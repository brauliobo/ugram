import cancelSelection from '@helpers/dom/cancelSelection';
import findUpClassName from '@helpers/dom/findUpClassName';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import backend from '@backend';
import {EntityKind} from '@backend/model';

const SUPPORTED_ENTITY_KINDS = new Set([
    EntityKind.BOLD,
    EntityKind.ITALIC,
    EntityKind.UNDERLINE,
    EntityKind.STRIKE,
    EntityKind.SPOILER,
    EntityKind.CUSTOM_EMOJI,
    EntityKind.EMOJI,
    EntityKind.FORMATTED_DATE
]);
export default function getRichSelection(target) {
    const selection = target.ownerDocument.defaultView.getSelection();
    const range = selection.getRangeAt(0);
    const { startContainer, startOffset, endContainer, endOffset } = range;
    const startValue = startContainer.nodeValue;
    const endValue = endContainer.nodeValue;
    // * find the index
    const needle = '\x02';
    const container = findUpClassName(target, 'spoilers-container');
    const skipSelectors = ['.reply'];
    const s = skipSelectors.map((selector) => {
        const element = container.querySelector(selector);
        if (element) {
            const textNode = document.createTextNode('');
            element.replaceWith(textNode);
            return [textNode, element];
        }
    }).filter(Boolean);
    let insertedStartNode, insertedEndNode;
    if (startValue === null) {
        startContainer.parentNode.insertBefore(insertedStartNode = document.createTextNode(needle), startOffset === 0 ? startContainer : startContainer.nextSibling);
    }
    if (endValue === null) {
        endContainer.parentNode.insertBefore(insertedEndNode = document.createTextNode(needle), endOffset === 0 ? endContainer : endContainer.nextSibling);
    }
    if (startContainer === endContainer && !insertedStartNode) {
        startContainer.nodeValue = startValue.slice(0, startOffset) + needle + startValue.slice(startOffset, endOffset) + needle + startValue.slice(endOffset);
    }
    else {
        if (!insertedEndNode)
            endContainer.nodeValue = endValue.slice(0, endOffset) + needle + endValue.slice(endOffset);
        if (!insertedStartNode)
            startContainer.nodeValue = startValue.slice(0, startOffset) + needle + startValue.slice(startOffset);
    }
    const { value: valueBefore } = getRichValueWithCaret(container);
    const startIndex = valueBefore.indexOf(needle);
    const endIndex = valueBefore.indexOf(needle, startIndex + 1) - 1;
    if (insertedStartNode)
        insertedStartNode.remove();
    else
        startContainer.nodeValue = startValue;
    if (insertedEndNode)
        insertedEndNode.remove();
    else
        endContainer.nodeValue = endValue;
    // * have to fix entities
    const { value: valueAfter, entities } = getRichValueWithCaret(container, true);
    const value = valueAfter.slice(startIndex, endIndex);
    const entityModel = backend.model.entity;
    for (let i = 0; i < entities.length; ++i) {
        const entity = entities[i];
        const startOffset = entity.offset;
        const endOffset = startOffset + entity.length;
        if (endOffset < startIndex || startOffset >= endIndex || !SUPPORTED_ENTITY_KINDS.has(entityModel.kind(entity))) {
            entities.splice(i--, 1);
            continue;
        }
        entity.offset = Math.max(startOffset - startIndex, 0);
        const distance = Math.max(startIndex - startOffset, 0);
        const maxLength = endIndex - startIndex - entity.offset;
        entity.length = Math.min(entity.length - distance, maxLength);
    }
    s.forEach(([textNode, element]) => textNode.replaceWith(element));
    cancelSelection();
    const quote = {
        text: value,
        entities: entities.length ? entities : undefined,
        offset: startIndex
    };
    return quote;
}
