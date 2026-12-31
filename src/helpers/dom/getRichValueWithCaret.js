/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import { MOUNT_CLASS_TO } from '@config/debug';
import combineSameEntities from '@lib/richTextProcessor/combineSameEntities';
import findConflictingEntity from '@lib/richTextProcessor/findConflictingEntity';
import sortEntities from '@lib/richTextProcessor/sortEntities';
import getRichElementValue, { SELECTION_SEPARATOR } from '@helpers/dom/getRichElementValue';
import { SINGLE_ENTITY_KINDS } from '@lib/richTextProcessor';
import backend from '@backend';
export function getCaretPos(field) {
    const sel = field.ownerDocument.defaultView.getSelection();
    let selNode;
    let selOffset;
    if (sel === null || sel === void 0 ? void 0 : sel.rangeCount) {
        const range = sel.getRangeAt(0);
        const startOffset = range.startOffset;
        if (range.startContainer &&
            range.startContainer == range.endContainer &&
            startOffset == range.endOffset) {
            // * if focused on img, or caret has been set via placeCaretAtEnd
            const possibleChildrenFocusOffset = startOffset - 1;
            const childNodes = field.childNodes;
            if (range.startContainer === field && childNodes[possibleChildrenFocusOffset]) {
                selNode = childNodes[possibleChildrenFocusOffset];
                selOffset = 0;
                for (let i = 0; i < range.endOffset; ++i) {
                    const node = childNodes[i];
                    const value = node.nodeValue || node.alt;
                    if (value) {
                        selOffset += value.length;
                    }
                }
            }
            else {
                selNode = range.startContainer;
                selOffset = startOffset;
            }
        }
    }
    return { node: selNode, offset: selOffset };
}
export default function getRichValueWithCaret(field, withEntities = true, withCaret = true) {
    const lines = [];
    const line = [];
    const { node: selNode, offset: selOffset } = !(field instanceof DocumentFragment) && withCaret && getCaretPos(field);
    const entities = withEntities ? [] : undefined;
    const offset = { offset: 0 };
    if (field instanceof DocumentFragment) {
        let curChild = field.firstChild;
        while (curChild) {
            getRichElementValue(curChild, lines, line, selNode, selOffset, entities, offset);
            curChild = curChild.nextSibling;
        }
    }
    else {
        getRichElementValue(field, lines, line, selNode, selOffset, entities, offset);
    }
    if (line.length) {
        lines.push(line.join(''));
    }
    let value = lines.join('\n');
    const caretPos = value.indexOf(SELECTION_SEPARATOR);
    if (caretPos !== -1) {
        value = value.substr(0, caretPos) + value.substr(caretPos + 1);
    }
    value = value.replace(/\u00A0/g, ' ');
    if (entities === null || entities === void 0 ? void 0 : entities.length) {
        // ! cannot do that here because have the same check before the sending in RichTextProcessor.parseMarkdown
        /* const entity = entities[entities.length - 1];
        const length = value.length;
        const trimmedLength = value.trimRight().length;
        if(length !== trimmedLength) {
          entity.length -= length - trimmedLength;
        } */
        const entityModel = backend.model.entity;
        const singleEntities = entities.filter((entity) => SINGLE_ENTITY_KINDS.has(entityModel.kind(entity)));
        for (let i = 0; i < entities.length; ++i) { // * filter conflicting entities
            const entity = entities[i];
            if (SINGLE_ENTITY_KINDS.has(entityModel.kind(entity))) {
                continue;
            }
            const conflictingEntity = findConflictingEntity(singleEntities, entity);
            if (!conflictingEntity) {
                continue;
            }
            entity.length = conflictingEntity.offset - entity.offset;
            if (entity.length <= 0) {
                entities.splice(i--, 1);
            }
        }
        combineSameEntities(entities);
        sortEntities(entities);
    }
    return { value, entities, caretPos };
}
MOUNT_CLASS_TO.getCaretPos = getCaretPos;
MOUNT_CLASS_TO.getRichValueWithCaret = getRichValueWithCaret;
