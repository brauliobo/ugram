import backend from '@backend';
import {RichBlockKind, RichListItemKind, RichTextKind} from '@backend/model';
import wrapTelegramRichText from '@lib/richTextProcessor/wrapTelegramRichText';
import {MATH_MARKER_RE, decodeInlineMath} from '@helpers/math/mathMarker';

export function richMessageToPage(richMessage) {
  const richDocModel = backend.model.richDocument;
  return richDocModel.createPage({
    rtl: richDocModel.isRtl(richMessage),
    part: richDocModel.isPart(richMessage),
    url: '',
    blocks: richMessage.blocks || [],
    photos: richMessage.photos || [],
    documents: richMessage.documents || [],
    views: 0
  });
}

export function isRichMessagePart(richMessage) {
  return backend.model.richDocument.isPart(richMessage);
}

export function flattenRichMessageSummary(richMessage, maxLength = 100) {
  if(!richMessage) {
    return emptySummary();
  }
  const summary = emptySummary();
  appendBlocks(summary, richMessage.blocks || []);
  if(maxLength && summary.text.length > maxLength) {
    // Hard-truncate to maxLength. Don't use limitSymbols() here: it trims *leading* whitespace,
    // which would shift every entity offset out of alignment (and its soft +10 slack means it
    // wouldn't actually cut at maxLength). trimEnd() only can't move earlier offsets. Clamp entities
    // to the cut boundary (before the ellipsis) so none spills over.
    const truncated = summary.text.slice(0, maxLength).trimEnd();
    summary.text = truncated + '...';
    summary.entities = summary.entities.filter((entity) => entity.offset < truncated.length);
    for(const entity of summary.entities) {
      entity.length = Math.min(entity.length, truncated.length - entity.offset);
    }
  }
  return summary;
}

export function flattenRichMessageSummaryText(richMessage, maxLength) {
  return flattenRichMessageSummary(richMessage, maxLength).text;
}

function emptySummary() {
  return backend.model.entity.createTextWithEntities('', []);
}

function emptyRichText() {
  return backend.model.richDocument.createText(RichTextKind.EMPTY);
}

function appendBlocks(summary, blocks, prefix = '') {
  for(const block of blocks) {
    appendBlock(summary, block, prefix);
  }
}

function appendBlock(summary, block, prefix = '') {
  const richDocModel = backend.model.richDocument;
  const blockKind = richDocModel.blockKind(block);
  switch(blockKind) {
    case RichBlockKind.TITLE:
    case RichBlockKind.SUBTITLE:
    case RichBlockKind.HEADER:
    case RichBlockKind.SUBHEADER:
    case RichBlockKind.PARAGRAPH:
    case RichBlockKind.PREFORMATTED:
    case RichBlockKind.FOOTER:
    case RichBlockKind.KICKER:
    case RichBlockKind.HEADING_1:
    case RichBlockKind.HEADING_2:
    case RichBlockKind.HEADING_3:
    case RichBlockKind.HEADING_4:
    case RichBlockKind.HEADING_5:
    case RichBlockKind.HEADING_6:
    case RichBlockKind.THINKING:
      appendRichTextLine(summary, block.text, prefix);
      break;
    case RichBlockKind.MATH:
      appendPlainLine(summary, block.source, prefix);
      break;
    case RichBlockKind.BLOCKQUOTE:
    case RichBlockKind.PULLQUOTE:
      appendRichTextLine(summary, block.text, prefix);
      appendRichTextLine(summary, block.caption, prefix);
      break;
    case RichBlockKind.BLOCKQUOTE_BLOCKS:
      appendBlocks(summary, block.blocks, prefix);
      appendRichTextLine(summary, block.caption, prefix);
      break;
    case RichBlockKind.LIST:
      block.items.forEach((item) => {
        const itemPrefix = prefix + '- ';
        if(richDocModel.listItemKind(item) === RichListItemKind.TEXT) {
          appendRichTextLine(summary, item.text, itemPrefix);
        } else {
          appendBlocks(summary, item.blocks, itemPrefix);
        }
      });
      break;
    case RichBlockKind.ORDERED_LIST: {
      const reversed = richDocModel.isReversed(block);
      block.items.forEach((item, index) => {
        const start = block.start ?? (reversed ? block.items.length : 1);
        const num = item.num || `${reversed ? start - index : start + index}`;
        const itemPrefix = `${prefix}${num}. `;
        if(richDocModel.listItemKind(item) === RichListItemKind.ORDERED_TEXT) {
          appendRichTextLine(summary, item.text, itemPrefix);
        } else {
          appendBlocks(summary, item.blocks, itemPrefix);
        }
      });
      break;
    }
    case RichBlockKind.TABLE: {
      appendRichTextLine(summary, block.title, prefix);
      const empty = emptyRichText();
      for(const row of block.rows) {
        appendTextWithEntitiesLine(summary, joinCells(row.cells.map((cell) => cell.text || empty)), prefix);
      }
      break;
    }
    case RichBlockKind.DETAILS:
      appendRichTextLine(summary, block.title, prefix);
      appendBlocks(summary, block.blocks, prefix);
      break;
    case RichBlockKind.PHOTO:
      appendCaptionOrFallback(summary, block.caption, 'Photo', prefix);
      break;
    case RichBlockKind.VIDEO:
      appendCaptionOrFallback(summary, block.caption, 'Video', prefix);
      break;
    case RichBlockKind.AUDIO:
      appendCaptionOrFallback(summary, block.caption, 'Audio', prefix);
      break;
    case RichBlockKind.MAP:
      appendCaptionOrFallback(summary, block.caption, 'Location', prefix);
      break;
    case RichBlockKind.EMBED:
    case RichBlockKind.EMBED_POST:
      appendCaptionOrFallback(summary, block.caption, 'Embed', prefix);
      break;
    case RichBlockKind.COLLAGE:
    case RichBlockKind.SLIDESHOW:
      appendCaptionOrFallback(summary, block.caption, 'Media', prefix);
      if(isSummaryEmpty(summary)) {
        appendBlocks(summary, block.items, prefix);
      }
      break;
    case RichBlockKind.COVER:
      appendBlock(summary, block.cover, prefix);
      break;
    case RichBlockKind.RELATED_ARTICLES:
      appendRichTextLine(summary, block.title, prefix);
      for(const article of block.articles) {
        appendPlainLine(summary, article.title, prefix);
        appendPlainLine(summary, article.description, prefix);
      }
      break;
    case RichBlockKind.UNSUPPORTED:
      appendPlainLine(summary, 'Unsupported block', prefix);
      break;
    case RichBlockKind.DIVIDER:
    case RichBlockKind.ANCHOR:
    case RichBlockKind.CHANNEL:
      break;
    default:
      appendPlainLine(summary, `Unsupported block: ${richDocModel.blockTypeName(block)}`, prefix);
      break;
  }
}

function appendCaptionOrFallback(summary, caption, fallback, prefix = '') {
  const before = summary.text;
  appendRichTextLine(summary, caption?.text || emptyRichText(), prefix);
  if(summary.text === before) {
    appendPlainLine(summary, fallback, prefix);
  }
}

function appendRichTextLine(summary, richText, prefix = '') {
  appendTextWithEntitiesLine(summary, wrapSummaryRichText(richText), prefix);
}

// wrapTelegramRichText carries inline math (`textMath`) as an opaque `\x02<base64>\x02` marker for the
// IV's Temml renderer. Summaries are plain text, so decode markers back to the raw LaTeX source and
// shift any following entities by the length delta so their offsets stay aligned.
function wrapSummaryRichText(richText) {
  const textWithEntities = wrapTelegramRichText(richText);
  const {text} = textWithEntities;
  if(!text.includes('\x02')) {
    return textWithEntities;
  }
  let out = '';
  let last = 0;
  const shifts = [];
  for(const match of text.matchAll(MATH_MARKER_RE)) {
    const source = decodeInlineMath(match[1]);
    out += text.slice(last, match.index) + source;
    const markerEnd = match.index + match[0].length;
    shifts.push({from: markerEnd, delta: source.length - match[0].length});
    last = markerEnd;
  }
  out += text.slice(last);
  const shiftOffset = (offset) => {
    let delta = 0;
    for(const shift of shifts) {
      if(offset >= shift.from) delta += shift.delta;
    }
    return offset + delta;
  };
  return backend.model.entity.createTextWithEntities(
    out,
    (textWithEntities.entities || []).map((entity) => Object.assign({}, entity, {offset: shiftOffset(entity.offset)}))
  );
}

function appendTextWithEntitiesLine(summary, textWithEntities, prefix = '') {
  if(!textWithEntities.text.trim()) {
    return;
  }
  const lineStart = summary.text ? summary.text.length + 1 : 0;
  if(summary.text) {
    summary.text += '\n';
  }
  summary.text += prefix + textWithEntities.text;
  appendEntities(summary, textWithEntities.entities, lineStart + prefix.length);
}

function appendPlainLine(summary, text, prefix = '') {
  if(!text?.trim()) {
    return;
  }
  appendTextWithEntitiesLine(summary, backend.model.entity.createTextWithEntities(text, []), prefix);
}

function appendEntities(summary, entities, offset) {
  for(const entity of entities || []) {
    summary.entities.push(Object.assign({}, entity, {offset: entity.offset + offset}));
  }
}

function joinCells(cells) {
  const joined = emptySummary();
  for(const [index, cell] of cells.entries()) {
    const textWithEntities = wrapSummaryRichText(cell);
    const offset = joined.text.length + (index ? 1 : 0);
    if(index) {
      joined.text += '\t';
    }
    joined.text += textWithEntities.text;
    appendEntities(joined, textWithEntities.entities, offset);
  }
  return joined;
}

function isSummaryEmpty(summary) {
  return !summary.text.trim();
}
