import {MATH_MARKER_RE, STX} from '@helpers/math/mathMarker';

const createSegmenter = () => {
  const Segmenter = Intl.Segmenter;
  if(!Segmenter) return;

  try {
    return new Segmenter(undefined, {granularity: 'grapheme'});
  } catch{
    return;
  }
};

const segmenter = createSegmenter();
const MARK = (() => {
  try {
    return new RegExp('\\p{Mark}', 'u');
  } catch{
    return undefined;
  }
})();

const codePoint = (value) => value?.codePointAt(0);
const isRegionalIndicator = (value) => {
  const point = codePoint(value);
  return point >= 0x1F1E6 && point <= 0x1F1FF;
};
const isEmojiModifier = (value) => {
  const point = codePoint(value);
  return point >= 0x1F3FB && point <= 0x1F3FF;
};
const isVariationSelector = (value) => {
  const point = codePoint(value);
  return (point >= 0xFE00 && point <= 0xFE0F) || (point >= 0xE0100 && point <= 0xE01EF);
};
const isEmojiTag = (value) => {
  const point = codePoint(value);
  return point >= 0xE0020 && point <= 0xE007F;
};
const isMark = (value) => MARK ?
  MARK.test(value) :
  /[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]/.test(value);
const isAttached = (value) => isMark(value) ||
  isVariationSelector(value) ||
  isEmojiModifier(value) ||
  isEmojiTag(value);

function splitGraphemesFallbackPlain(text) {
  const points = Array.from(text);
  const result = [];

  for(let i = 0; i < points.length; ++i) {
    let current = points[i];

    if(current === '\r' && points[i + 1] === '\n') {
      current += points[++i];
    } else if(isRegionalIndicator(current) && isRegionalIndicator(points[i + 1])) {
      current += points[++i];
    }

    while(i + 1 < points.length) {
      const next = points[i + 1];
      if(isAttached(next)) {
        current += next;
        ++i;
        continue;
      }

      if(next === '\u200d' && i + 2 < points.length) {
        current += next + points[i + 2];
        i += 2;
        continue;
      }

      break;
    }

    result.push(current);
  }

  return result;
}

const splitMathMarkers = (text, splitPlain) => {
  const result = [];
  const marker = new RegExp(MATH_MARKER_RE.source, MATH_MARKER_RE.flags);
  let offset = 0;
  let match;
  while((match = marker.exec(text))) {
    if(match.index > offset) result.push(...splitPlain(text.slice(offset, match.index)));
    result.push(match[0]);
    offset = match.index + match[0].length;
  }
  if(offset < text.length) {
    result.push(...splitPlain(text.slice(offset)));
  }
  return result;
};

export function splitGraphemesFallback(text) {
  return splitMathMarkers(text, splitGraphemesFallbackPlain);
}

const MATH_MARKER_PAYLOAD_RE = /^[A-Za-z0-9+/=]$/;

function getPendingMathMarkerIndex(length, getGrapheme) {
  for(let index = length - 1; index >= 0; --index) {
    const grapheme = getGrapheme(index);
    if(grapheme === STX) return index;
    if(!MATH_MARKER_PAYLOAD_RE.test(grapheme)) return -1;
  }
  return -1;
}

function appendCanCompleteMathMarker(previousText, text) {
  return text.indexOf(STX, previousText.length) !== -1;
}

function splitGraphemesPlain(text) {
  if(!text) return [];
  if(!segmenter) return splitGraphemesFallbackPlain(text);
  return Array.from(segmenter.segment(text), ({segment}) => segment);
}

export function splitGraphemes(text) {
  return splitMathMarkers(text, splitGraphemesPlain);
}

export function getGraphemeOffsets(text) {
  const offsets = [0];
  let offset = 0;
  for(const grapheme of splitGraphemes(text)) {
    offset += grapheme.length;
    offsets.push(offset);
  }
  return offsets;
}

export function updateGraphemes(
  previousText,
  previousGraphemes,
  text,
  append = text.startsWith(previousText),
  details
) {
  if(text === previousText) {
    if(details) details.changedFrom = previousGraphemes.length;
    return previousGraphemes;
  }
  if(!previousText || !append || !previousGraphemes.length) {
    const graphemes = splitGraphemes(text);
    if(details) details.changedFrom = getCommonGraphemePrefixLength(previousGraphemes, graphemes);
    return graphemes;
  }

  const pendingIndex = appendCanCompleteMathMarker(previousText, text) ?
    getPendingMathMarkerIndex(previousGraphemes.length, (index) => previousGraphemes[index]) :
    -1;
  const rescanIndex = pendingIndex === -1 ? previousGraphemes.length - 1 : pendingIndex;
  let rescanFrom = previousText.length;
  for(let index = previousGraphemes.length - 1; index >= rescanIndex; --index) {
    rescanFrom -= previousGraphemes[index].length;
  }
  const nextTail = splitGraphemes(text.slice(rescanFrom));
  const tailCommonPrefix = getCommonGraphemePrefixLength(
    previousGraphemes.slice(rescanIndex),
    nextTail
  );
  previousGraphemes.splice(
    rescanIndex,
    previousGraphemes.length - rescanIndex,
    ...nextTail
  );
  if(details) details.changedFrom = rescanIndex + tailCommonPrefix;
  return previousGraphemes;
}

export function updateGraphemeOffsets(
  previousText,
  previousOffsets,
  text,
  append = text.startsWith(previousText)
) {
  if(text === previousText) return previousOffsets;
  if(!previousText || !append || previousOffsets.length < 2) {
    return getGraphemeOffsets(text);
  }

  const pendingIndex = appendCanCompleteMathMarker(previousText, text) ?
    getPendingMathMarkerIndex(
      previousOffsets.length - 1,
      (index) => previousText.slice(previousOffsets[index], previousOffsets[index + 1])
    ) :
    -1;
  const rescanIndex = pendingIndex === -1 ? previousOffsets.length - 2 : pendingIndex;
  const rescanFrom = previousOffsets[rescanIndex];
  const tail = getGraphemeOffsets(text.slice(rescanFrom));
  previousOffsets.length = rescanIndex + 1;
  for(let index = 1; index < tail.length; ++index) {
    previousOffsets.push(rescanFrom + tail[index]);
  }
  return previousOffsets;
}

export function snapGraphemeOffsetUp(offsets, offset) {
  let low = 0;
  let high = offsets.length - 1;
  while(low < high) {
    const middle = (low + high) >>> 1;
    if(offsets[middle] < offset) low = middle + 1;
    else high = middle;
  }
  return offsets[low];
}

export function snapGraphemeOffsetDown(offsets, offset) {
  let low = 0;
  let high = offsets.length - 1;
  while(low < high) {
    const middle = (low + high + 1) >>> 1;
    if(offsets[middle] > offset) high = middle - 1;
    else low = middle;
  }
  return offsets[low];
}

export function getCommonGraphemePrefixLength(left, right) {
  const length = Math.min(left.length, right.length);
  let index = 0;
  while(index < length && left[index] === right[index]) ++index;
  return index;
}
