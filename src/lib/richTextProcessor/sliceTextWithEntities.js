import backend from '@backend';
import {EntityKind} from '@backend/model';

const ATOMIC = new Set([
  EntityKind.MENTION,
  EntityKind.MENTION_NAME,
  EntityKind.HASHTAG,
  EntityKind.CASHTAG,
  EntityKind.BOT_COMMAND,
  EntityKind.URL,
  EntityKind.TEXT_URL,
  EntityKind.EMAIL,
  EntityKind.PHONE,
  EntityKind.BANK_CARD,
  EntityKind.CUSTOM_EMOJI,
  EntityKind.EMOJI,
  EntityKind.IMAGE,
  EntityKind.TIMESTAMP,
  EntityKind.FORMATTED_DATE,
  EntityKind.ANCHOR,
  EntityKind.DIFF_REPLACE
]);

const ZERO_LENGTH = new Set([
  EntityKind.LINEBREAK,
  EntityKind.CARET
]);

/** Sorted UTF-16 indices of every grapheme boundary, including 0 and text.length. */
function graphemeBoundaries(text) {
  const seg = new Intl.Segmenter(undefined, {granularity: 'grapheme'});
  const out = [];
  for(const {index} of seg.segment(text)) {
    out.push(index);
  }
  out.push(text.length);
  return out;
}

/** Smallest boundary >= i. */
function snapUp(boundaries, i) {
  let lo = 0, hi = boundaries.length - 1;
  while(lo < hi) {
    const mid = (lo + hi) >>> 1;
    if(boundaries[mid] < i) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return boundaries[lo];
}

/** Largest boundary <= i. */
function snapDown(boundaries, i) {
  let lo = 0, hi = boundaries.length - 1;
  while(lo < hi) {
    const mid = (lo + hi + 1) >>> 1;
    if(boundaries[mid] > i) {
      hi = mid - 1;
    } else {
      lo = mid;
    }
  }
  return boundaries[lo];
}

/**
 * Slices `text` over the UTF-16 range `[from, to)` while preserving entity
 * integrity. Boundaries are snapped inward to the nearest grapheme cluster so
 * surrogate pairs and emoji sequences are never split. Entities are clipped
 * to the resulting range; atomic entities (mentions, links, custom emoji,
 * etc.) are dropped if a boundary falls inside them. Returns the sliced text,
 * the adjusted entities, and the actual `from`/`to` used after snapping.
 */
export function sliceTextWithEntities(text, entities, from, to) {
  const entityModel = backend.model.entity;
  from = Math.max(0, Math.min(from, text.length));
  to = Math.max(0, Math.min(to, text.length));
  if(to < from) {
    to = from;
  }
  const boundaries = graphemeBoundaries(text);
  const start = snapUp(boundaries, from);
  let end = snapDown(boundaries, to);
  if(end < start) {
    end = start;
  }
  const slicedText = text.slice(start, end);
  const out = [];
  for(const e of entities) {
    const eStart = e.offset ?? 0;
    const eLen = e.length ?? 0;
    const eEnd = eStart + eLen;
    const kind = entityModel.kind(e);
    if(ZERO_LENGTH.has(kind)) {
      if(eStart >= start && eStart <= end) {
        out.push(Object.assign({}, e, {offset: eStart - start, length: 0}));
      }
      continue;
    }
    if(eEnd <= start || eStart >= end) {
      continue;
    }
    const fullyInside = eStart >= start && eEnd <= end;
    if(!fullyInside && ATOMIC.has(kind)) {
      continue;
    }
    const newStart = Math.max(eStart, start);
    const newEnd = Math.min(eEnd, end);
    out.push(Object.assign({}, e, {offset: newStart - start, length: newEnd - newStart}));
  }
  return {text: slicedText, entities: out, from: start, to: end};
}
