import {MATH_MARKER_RE} from '@helpers/math/mathMarker';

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

function splitGraphemesPlain(text) {
  if(!text) return [];
  if(!segmenter) return splitGraphemesFallbackPlain(text);
  return Array.from(segmenter.segment(text), ({segment}) => segment);
}

export function splitGraphemes(text) {
  return splitMathMarkers(text, splitGraphemesPlain);
}
