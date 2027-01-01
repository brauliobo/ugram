/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import matchUrlProtocol from '@lib/richTextProcessor/matchUrlProtocol';
import { BOM_REG_EXP } from '@helpers/string/bom';
import { ENTITY_ELEMENT_MAP } from '@lib/richTextProcessor/wrapRichText';
import backend from '@backend';
import {EntityKind} from '@backend/model';
function join(...arr) {
    return arr.join(', ');
}
// https://core.telegram.org/bots/api#html-style
export const markdownTags = {
    bold: {
        match: join('[style*="bold"]', '[style*="font-weight: 700"]', '[style*="font-weight: 600"]', '[style*="font-weight:700"]', '[style*="font-weight:600"]', 'b', 'strong', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'),
        entityName: 'messageEntityBold'
    },
    underline: {
        match: join('[style*="underline"]', 'u', 'ins'),
        entityName: 'messageEntityUnderline'
    },
    italic: {
        match: join('[style*="italic"]', 'i', 'em'),
        entityName: 'messageEntityItalic'
    },
    monospace: {
        match: join('[style*="monospace"]', '[face*="monospace"]', 'pre'),
        entityName: 'messageEntityCode'
    },
    strikethrough: {
        match: join('[style*="line-through"]', '[style*="strikethrough"]', 'strike', 'del', 's'),
        entityName: 'messageEntityStrike'
    },
    link: {
        match: 'A:not(.follow)',
        entityName: 'messageEntityTextUrl'
    },
    mentionName: {
        match: 'A.follow',
        entityName: 'messageEntityMentionName'
    },
    spoiler: {
        match: '[style*="spoiler"]',
        entityName: 'messageEntitySpoiler'
    },
    quote: {
        match: join('[style*="quote"]', '.quote'),
        entityName: 'messageEntityBlockquote'
    },
    date: {
        match: join('[style*="date"]', '.formatted-date'),
        entityName: 'messageEntityFormattedDate'
    }
    // customEmoji: {
    //   match: '.custom-emoji',
    //   entityName: 'messageEntityCustomEmoji'
    // }
};
const tabulationMatch = join('[style*="table-cell"]', 'th', 'td');
/* export function getDepth(child: Node, container?: Node) {
  let depth = 0;

  do {
    if(child === container) {
      return depth;
    }

    ++depth;
  } while((child = child.parentNode) !== null);

  return depth;
} */
const BLOCK_TAGS = new Set([
    'DIV',
    'P',
    'BR',
    'LI',
    'SECTION',
    'H6',
    'H5',
    'H4',
    'H3',
    'H2',
    'H1',
    'TR',
    'OL',
    'UL',
    'BLOCKQUOTE'
]);
// const INSERT_NEW_LINE_TAGS = new Set([
//   'OL',
//   'UL'
// ]);
export const SELECTION_SEPARATOR = '\x01';
export function getFormattedDateEntityByElement(element, offset, length) {
    const dateStr = element.dataset.date;
    const date = dateStr ? +dateStr : undefined;
    return backend.model.entity.create(EntityKind.FORMATTED_DATE, Object.assign(Object.assign({ pFlags: {}, date: 0 }, (ENTITY_ELEMENT_MAP.get(element) || {})), (date ? { date } : {}), { offset, length }));
}
function pushEntity(entities, entity) {
    entities.push(entity);
    return entity;
}
function checkElementForEntity(element, value, entities, offset, line, currentEntities) {
    var _a, _b, _c, _d;
    // let closestTag: MarkdownTag, closestElementByTag: Element, closestDepth = Infinity;
    for (const type in markdownTags) {
        const tag = markdownTags[type];
        const closest = element.closest(tag.match + ', [contenteditable="true"]');
        if ((closest === null || closest === void 0 ? void 0 : closest.getAttribute('contenteditable')) !== null) {
            /* const depth = getDepth(closest, parentElement.closest('[contenteditable]'));
            if(closestDepth > depth) {
              closestDepth = depth;
              closestTag = tag;
              closestElementByTag = closest;
            } */
            continue;
        }
        let codeElement;
        if (tag.entityName === 'messageEntityCode' && (codeElement = element.closest('[data-language]'))) {
            (currentEntities[_a = tag.entityName] || (currentEntities[_a] = pushEntity(entities, backend.model.entity.create(EntityKind.PRE, {
                language: codeElement.dataset.language || '',
                offset: offset.offset,
                length: 0
            })))).length += value.length;
        }
        else if (tag.entityName === 'messageEntityTextUrl') {
            if (!value) {
                continue;
            }
            let entity = currentEntities[tag.entityName];
            if (!entity) {
                let good = false;
                try {
                    const url1 = new URL(closest.href);
                    const url1String = url1.toString();
                    const isRealUrl = url1.protocol === 'http:' || url1.protocol === 'https:';
                    if (!isRealUrl) {
                        throw 1;
                    }
                    let url2Before = value;
                    if (!matchUrlProtocol(url2Before)) {
                        url2Before = 'https://' + url2Before;
                    }
                    let url2;
                    let url2String;
                    try {
                        url2 = new URL(url2Before);
                        url2String = url2.toString();
                    }
                    catch (err) { }
                    const isSameUrl = url1String === url2String;
                    good = !isSameUrl;
                }
                catch (err) { }
                good && (entity = currentEntities[tag.entityName] = pushEntity(entities, {
                    _: tag.entityName,
                    url: closest.href,
                    offset: offset.offset,
                    length: 0
                }));
            }
            if (entity) {
                entity.length += value.length;
            }
        }
        else if (tag.entityName === 'messageEntityMentionName') {
            (currentEntities[_b = tag.entityName] || (currentEntities[_b] = pushEntity(entities, {
                _: tag.entityName,
                offset: offset.offset,
                length: 0,
                user_id: closest.dataset.follow.toUserId()
            }))).length += value.length;
        }
        else if (tag.entityName === 'messageEntityBlockquote') {
            (currentEntities[_c = tag.entityName] || (currentEntities[_c] = pushEntity(entities, {
                _: tag.entityName,
                pFlags: {
                    collapsed: /* closest.classList.contains('can-send-collapsed') &&  */ !!closest.dataset.collapsed || undefined
                },
                offset: offset.offset,
                length: 0
            }))).length += value.length;
        }
        else if (tag.entityName === 'messageEntityFormattedDate') {
            if (!value) {
                continue;
            }
            const entity = getFormattedDateEntityByElement(closest, offset.offset, value.length);
            const { originalText, fakeText } = closest.dataset;
            if (originalText) { // * fix the text
                entity.length = originalText.length + value.length - fakeText.length; // * can have \x02 (quoting), calculating the difference
                offset.offset += originalText.length - fakeText.length;
                line[line.length - 1] = line[line.length - 1].replace(fakeText, originalText);
            }
            entities.push(entity);
        } /*  else if(tag.entityName === 'messageEntityCustomEmoji') {
          entities.push({
            _: tag.entityName,
            document_id: (closest as HTMLElement).dataset.docId,
            offset: offset.offset,
            length: emoji.length
          });
        } */
        else {
            // * ignore local visible entities
            if (!(tag.entityName === 'messageEntityUnderline' &&
                closest.classList.contains('anchor-url') &&
                closest === element)) {
                (currentEntities[_d = tag.entityName] || (currentEntities[_d] = pushEntity(entities, {
                    _: tag.entityName,
                    offset: offset.offset,
                    length: 0
                }))).length += value.length;
            }
        }
    }
}
function isLineEmpty(line) {
    const { length } = line;
    if (!length) {
        return true;
    }
    if (line[length - 1] === SELECTION_SEPARATOR && length === SELECTION_SEPARATOR.length) {
        return true;
    }
    return false;
}
export default function getRichElementValue(node, lines, line, selNode, selOffset, entities, offset = { offset: 0 }, currentEntities = {}) {
    var _a, _b;
    if (node.nodeType === node.TEXT_NODE) { // TEXT
        let nodeValue = node.nodeValue;
        // if(nodeValue[0] === BOM) {
        nodeValue = nodeValue.replace(BOM_REG_EXP, '');
        // }
        /* const tabulation = node.parentElement?.closest(tabulationMatch + ', [contenteditable]');
        if(tabulation?.getAttribute('contenteditable') === null) {
          nodeValue += ' ';
          // line.push('\t');
          // ++offset.offset;
        } */
        if (nodeValue) {
            if (selNode === node) {
                line.push(nodeValue.substr(0, selOffset) + SELECTION_SEPARATOR + nodeValue.substr(selOffset));
            }
            else {
                line.push(nodeValue);
            }
        }
        else if (selNode === node) {
            line.push(SELECTION_SEPARATOR);
        }
        if (entities && nodeValue.length && node.parentElement) {
            checkElementForEntity(node.parentElement, nodeValue, entities, offset, line, currentEntities);
        }
        offset.offset += nodeValue.length;
        if (nodeValue.length) { // * track the last real-content offset (excludes trailing block line breaks)
            offset.contentEnd = offset.offset;
        }
        return;
    }
    if (node.nodeType !== node.ELEMENT_NODE) { // NON-ELEMENT
        return;
    }
    const pushLine = () => {
        lines.push(line.join(''));
        line.length = 0;
        ++offset.offset;
    };
    const isSelected = selNode === node;
    const isQuote = /* node.matches(markdownTags.quote.match) &&  */ node.matches('.quote'); // * can have inner formatted quotes, check by class
    const isBlock = BLOCK_TAGS.has(node.tagName) || isQuote;
    if (isBlock && ((line.length && line[line.length - 1].slice(-1) !== '\n') || node.tagName === 'BR' /*  || (BLOCK_TAGS.has(node.tagName) && lines.length) */)) {
        pushLine();
    }
    else {
        const alt = node.dataset.stickerEmoji || node.alt;
        const stickerEmoji = node.dataset.stickerEmoji;
        if (alt && entities) {
            checkElementForEntity(node, alt, entities, offset, line, currentEntities);
        }
        if (stickerEmoji && entities) {
            entities.push(backend.model.entity.create(EntityKind.CUSTOM_EMOJI, {
                customEmojiId: node.dataset.docId,
                offset: offset.offset,
                length: alt.length
            }));
        }
        if (alt) {
            line.push(alt);
            offset.offset += alt.length;
            offset.contentEnd = offset.offset;
        }
    }
    if (isSelected && !selOffset) {
        line.push(SELECTION_SEPARATOR);
    }
    const isTableCell = node.matches(tabulationMatch);
    const wasEntitiesLength = entities === null || entities === void 0 ? void 0 : entities.length;
    // const wasLinesLength = lines.length;
    let wasNodeEmpty = true;
    // * prefill currentEntities for current element
    if (node.getAttribute('contenteditable') === null && entities) {
        checkElementForEntity(node, '', entities, offset, line, currentEntities);
    }
    let curChild = node.firstChild;
    while (curChild) {
        getRichElementValue(curChild, lines, line, selNode, selOffset, entities, offset, curChild.nodeType === curChild.TEXT_NODE ? currentEntities : Object.assign({}, currentEntities));
        curChild = curChild.nextSibling;
        if (!isLineEmpty(line)) {
            wasNodeEmpty = false;
        }
    }
    if (isQuote) {
        const lastValue = line[line.length - 1];
        if (lastValue === null || lastValue === void 0 ? void 0 : lastValue.endsWith('\n')) { // slice last linebreak from quote
            line[line.length - 1] = lastValue.slice(0, -1);
            offset.offset -= 1;
        }
        // * inner line breaks of a quote can come from block children (<br>/<div>): their \n lands in the
        // * value but never in the blockquote length (only text nodes feed checkElementForEntity), so the
        // * last character would spill outside the quote. Re-span the entity up to the last content offset
        // * (trailing block line breaks excluded).
        const quoteEntity = currentEntities.messageEntityBlockquote;
        if (quoteEntity) {
            const contentEnd = Math.min((_a = offset.contentEnd) !== null && _a !== void 0 ? _a : offset.offset, offset.offset);
            quoteEntity.length = Math.max(0, contentEnd - quoteEntity.offset);
        }
    }
    // can test on text with list (https://www.who.int/initiatives/sports-and-health)
    if (wasNodeEmpty && ((_b = node.textContent) === null || _b === void 0 ? void 0 : _b.replace(/[\r\n]/g, ''))) {
        wasNodeEmpty = false;
    }
    if (isSelected && selOffset) {
        line.push(SELECTION_SEPARATOR);
    }
    if (isTableCell && node.nextSibling && !isLineEmpty(line)) {
        line.push(' ');
        ++offset.offset;
        // * combine entities such as url after adding space
        if (wasEntitiesLength !== undefined) {
            for (let i = wasEntitiesLength, length = entities.length; i < length; ++i) {
                ++entities[i].length;
            }
        }
    }
    if (isBlock && !wasNodeEmpty) {
        pushLine();
    }
    if (!wasNodeEmpty && node.tagName === 'P' && node.nextSibling) {
        lines.push('');
        ++offset.offset;
    }
}
