/*
 * https://github.com/morethanwords/tweb
 * Copyright (C) 2019-2021 Eduard Kuzmenko
 * https://github.com/morethanwords/tweb/blob/master/LICENSE
 */
import backend from '@backend';
import {EntityKind, RichTextKind} from '@backend/model';
import parseMarkdown from '@lib/richTextProcessor/parseMarkdown';
import sortEntities from '@lib/richTextProcessor/sortEntities';
import {encodeInlineMath} from '@helpers/math/mathMarker';

// * Escaped characters (\* \_ \` …) are stashed as Private Use Area placeholders — one distinct
// * code point per escapable char — so they pass through the emphasis regexes and parseMarkdown
// * WITHOUT being seen as markdown delimiters, then are restored to the literal char by cleanup().
// * (The old `\x00X\x00` triple left the literal X in the stream, which re-triggered *emphasis*.)
const ESCAPABLE = '\\*_`[]<>~|()#+-=!.';
const ESC_PUA_BASE = 0xE000;
// matches exactly the PUA range used for escape placeholders (ESC_PUA_BASE .. +ESCAPABLE.length-1)
const ESC_PUA_RE = new RegExp('[' + String.fromCharCode(ESC_PUA_BASE) + '-' + String.fromCharCode(ESC_PUA_BASE + ESCAPABLE.length - 1) + ']', 'g');
const SOH = '\x01';
// A footnote reference `[^id]` becomes `\x03N\x03` (N = its number). splitOnSentinels builds a
// clickable superscript directly from it — done as a dedicated sentinel (not `[N](#fn-N)` markdown)
// so the top-level parseMarkdown pass doesn't create a link entity that would sever the pair.
const FN_SENTINEL = '\x03';
const SUP_SENTINEL = '\x04';
const SUB_SENTINEL = '\x06';
const MARK_SENTINEL = '\x07';
const SENTINEL_KIND = {
  [SUP_SENTINEL]: RichTextKind.SUPERSCRIPT,
  [SUB_SENTINEL]: RichTextKind.SUBSCRIPT,
  [MARK_SENTINEL]: RichTextKind.MARKED
};
const SENTINEL_RE = /([\x03\x04\x06\x07])([^\x03\x04\x06\x07]+?)\1/g;

const CONVERTIBLE = new Set([
  EntityKind.BOLD,
  EntityKind.ITALIC,
  EntityKind.UNDERLINE,
  EntityKind.STRIKE,
  EntityKind.CODE,
  EntityKind.PRE,
  EntityKind.TEXT_URL,
  EntityKind.URL,
  EntityKind.EMAIL,
  EntityKind.PHONE,
  EntityKind.HIGHLIGHT,
  EntityKind.ANCHOR,
  EntityKind.SUBSCRIPT,
  EntityKind.SUPERSCRIPT
]);

// * preprocess CommonMark dialect into parseMarkdown's dialect.
// * parseMarkdown supports `**X**` (bold), `__X__` (italic — quirky), `_-_X_-_` (underline),
// * `~~X~~` (strike), `||X||` (spoiler), `` `X` ``, ``` ```pre``` ```, `[t](u)`.
// * It does NOT support `*X*`, `_X_`, `***X***`, `\X` escapes, `<url>`, HTML, $math$, [^fn].
function preprocess(raw, refs, footnoteNumbers) {
  let s = raw;
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<br\s*\/?>/gi, '\n');
  // <sub>X</sub>, <sup>X</sup>, <mark>X</mark> → sentinel pairs preserved through entity build,
  // converted to textSubscript/textSuperscript/textMarked in postProcessSentinels.
  s = s.replace(/<sub\b[^<>]*>([\s\S]*?)<\/sub>/gi, `${SUB_SENTINEL}$1${SUB_SENTINEL}`);
  s = s.replace(/<sup\b[^<>]*>([\s\S]*?)<\/sup>/gi, `${SUP_SENTINEL}$1${SUP_SENTINEL}`);
  s = s.replace(/<mark\b[^<>]*>([\s\S]*?)<\/mark>/gi, `${MARK_SENTINEL}$1${MARK_SENTINEL}`);
  // Strip layout / container tags (keep their inner text). Inline formatting tags (b/strong, i/em,
  // u, s/strike/del) are NOT stripped here — they are converted to real styling further below.
  s = s.replace(/<\/?(div|details|summary|p|span)\b[^<>]*>/gi, '');
  s = s.replace(/<(https?:\/\/[^\s<>]+)>/g, '[$1]($1)');
  s = s.replace(/<([\w.+-]+@[\w.-]+\.\w+)>/g, '[$1](mailto:$1)');
  // Footnote references [^id]. A known (defined) footnote → \x03N\x03, rendered as a clickable
  // superscript linking to its definition. An unknown one → a plain \x04id\x04 superscript.
  s = s.replace(/\[\^([^\]\n]+)\]/g, (_full, id) => {
    const n = footnoteNumbers?.get(id);
    return n !== undefined ? FN_SENTINEL + n + FN_SENTINEL : SUP_SENTINEL + id + SUP_SENTINEL;
  });
  // Reference-style links [text][id] → [text](url).
  if(refs && refs.size > 0) {
    s = s.replace(/\[([^\]\n]+)\]\[([^\]\n]+)\]/g, (full, text, id) => {
      const url = refs.get(String(id).toLowerCase());
      return url ? `[${text}](${url})` : full;
    });
  }
  // [text](url "title") → [text](url) — strip optional title.
  s = s.replace(/\[([^\]\n]+)\]\(\s*([^\s)]+)\s+"[^"]*"\s*\)/g, '[$1]($2)');
  // Inline math $X$ → a base64-protected marker carried verbatim to the IV, which renders it with
  // Temml. Encoding it here (before the escape / emphasis passes) keeps the raw LaTeX source intact.
  s = s.replace(/(?<!\\|\$)\$(?!\s|\$)([^$\n]+?)(?<!\s)\$(?!\$)/g, (_full, src) => encodeInlineMath(src));
  s = s.replace(/\\([\\*_`\[\]<>~|()#+\-=!.])/g, (_full, ch) => String.fromCharCode(ESC_PUA_BASE + ESCAPABLE.indexOf(ch)));
  // ***X*** / ___X___ → bold + italic, using parseMarkdown's `**X**` outer and `__X__` inner.
  // Must run BEFORE single `__X__` so the inserted inner `__` markers stay paired.
  const tripleReplacement = `${SOH}**${SOH}__${SOH}$1${SOH}__${SOH}**${SOH}`;
  s = s.replace(/___([^\n_\x00\x01]+?)___/g, tripleReplacement);
  s = s.replace(/\*\*\*([^\n*\x00\x01]+?)\*\*\*/g, tripleReplacement);
  // CommonMark __X__ (bold) → parseMarkdown's **X**. Content excludes \x01 so that
  // the inner `__` from triple replacements (wrapped in \x01) isn't matched.
  s = s.replace(/__([^\n_\x00\x01]+?)__/g, `${SOH}**$1**${SOH}`);
  // CommonMark *X* (italic) → parseMarkdown's __X__ (italic).
  s = s.replace(/(?<![*\\\x00\x01])\*(?![\s*\x00\x01])([^\n*\x00\x01]+?)(?<![\s\x00\x01])\*(?![*\x00\x01])/g, `${SOH}__$1__${SOH}`);
  // CommonMark _X_ (italic) → parseMarkdown's __X__. Skip when adjacent to word chars (snake_case).
  s = s.replace(/(?<![_\\\w\x00\x01])_(?![_\s\x00\x01])([^\n_\x00\x01]+?)(?<![\s\x00\x01])_(?![_\w\x00\x01])/g, `${SOH}__$1__${SOH}`);
  // Safe inline formatting HTML → parseMarkdown markers, SOH-wrapped so they parse in any position.
  // Runs after the emphasis passes so any `*` / `_` content inside is already converted and nests.
  s = s.replace(/<(?:strong|b)\b[^<>]*>([\s\S]*?)<\/(?:strong|b)>/gi, `${SOH}**$1**${SOH}`);
  s = s.replace(/<(?:em|i)\b[^<>]*>([\s\S]*?)<\/(?:em|i)>/gi, `${SOH}__$1__${SOH}`);
  s = s.replace(/<u\b[^<>]*>([\s\S]*?)<\/u>/gi, `${SOH}_-_$1_-_${SOH}`);
  s = s.replace(/<(?:s|strike|del)\b[^<>]*>([\s\S]*?)<\/(?:s|strike|del)>/gi, `${SOH}~~$1~~${SOH}`);
  return s;
}

function cleanup(s) {
  if(!s) return s;
  s = s.replace(/\x01/g, '');
  // restore escaped-char PUA placeholders back to their literal character
  s = s.replace(ESC_PUA_RE, (ch) => ESCAPABLE[ch.charCodeAt(0) - ESC_PUA_BASE]);
  return s;
}

function plain(richDocModel, s) {
  return s ? richDocModel.createText(RichTextKind.PLAIN, {text: s}) : richDocModel.createText(RichTextKind.EMPTY);
}

function wrapEntity(entityModel, richDocModel, entity, sourceText, inner) {
  switch(entityModel.kind(entity)) {
    case EntityKind.BOLD:
      return richDocModel.createText(RichTextKind.BOLD, {text: inner});
    case EntityKind.ITALIC:
      return richDocModel.createText(RichTextKind.ITALIC, {text: inner});
    case EntityKind.UNDERLINE:
      return richDocModel.createText(RichTextKind.UNDERLINE, {text: inner});
    case EntityKind.STRIKE:
      return richDocModel.createText(RichTextKind.STRIKE, {text: inner});
    case EntityKind.CODE:
    case EntityKind.PRE:
      return richDocModel.createText(RichTextKind.FIXED, {text: inner});
    case EntityKind.TEXT_URL:
      return richDocModel.createText(RichTextKind.URL, {text: inner, url: cleanup(entity.url), webpage_id: 0});
    case EntityKind.URL:
      return richDocModel.createText(RichTextKind.URL, {text: inner, url: cleanup(sourceText), webpage_id: 0});
    case EntityKind.EMAIL:
      return richDocModel.createText(RichTextKind.EMAIL, {text: inner, email: cleanup(sourceText)});
    case EntityKind.PHONE:
      return richDocModel.createText(RichTextKind.PHONE, {text: inner, phone: cleanup(sourceText)});
    case EntityKind.HIGHLIGHT:
      return richDocModel.createText(RichTextKind.MARKED, {text: inner});
    case EntityKind.ANCHOR:
      return richDocModel.createText(RichTextKind.ANCHOR, {text: inner, name: entity.name || ''});
    case EntityKind.SUBSCRIPT:
      return richDocModel.createText(RichTextKind.SUBSCRIPT, {text: inner});
    case EntityKind.SUPERSCRIPT:
      return richDocModel.createText(RichTextKind.SUPERSCRIPT, {text: inner});
    default:
      return inner;
  }
}

function buildSegment(entityModel, richDocModel, text, entities, from, to) {
  const parts = [];
  let cursor = from;
  let i = 0;
  while(i < entities.length) {
    const e = entities[i];
    const eStart = e.offset;
    const eEnd = e.offset + e.length;
    if(eStart < cursor || eEnd > to) {
      ++i;
      continue;
    }
    if(eStart > cursor) {
      parts.push(plain(richDocModel, cleanup(text.slice(cursor, eStart))));
    }
    const children = [];
    let j = i + 1;
    while(j < entities.length) {
      const c = entities[j];
      if(c.offset >= eStart && c.offset + c.length <= eEnd) {
        children.push(c);
        ++j;
      } else {
        break;
      }
    }
    const innerText = text.slice(eStart, eEnd);
    let inner;
    if(children.length > 0) {
      const adjusted = children.map((c) => Object.assign({}, c, {offset: c.offset - eStart}));
      inner = buildSegment(entityModel, richDocModel, innerText, adjusted, 0, innerText.length);
    } else {
      inner = parseAndBuild(entityModel, richDocModel, innerText);
    }
    parts.push(wrapEntity(entityModel, richDocModel, e, innerText, inner));
    cursor = eEnd;
    i = j;
  }
  if(cursor < to) {
    parts.push(plain(richDocModel, cleanup(text.slice(cursor, to))));
  }
  if(parts.length === 0) return richDocModel.createText(RichTextKind.EMPTY);
  if(parts.length === 1) return parts[0];
  return richDocModel.createText(RichTextKind.CONCAT, {texts: parts});
}

function parseAndBuild(entityModel, richDocModel, text) {
  if(!text) return richDocModel.createText(RichTextKind.EMPTY);
  const [t, entities] = parseMarkdown(text, [], true);
  const filtered = entities.filter((e) => CONVERTIBLE.has(entityModel.kind(e)));
  sortEntities(filtered);
  return buildSegment(entityModel, richDocModel, t, filtered, 0, t.length);
}

function splitOnSentinels(entityModel, richDocModel, text) {
  SENTINEL_RE.lastIndex = 0;
  const parts = [];
  let last = 0;
  let m;
  // A sentinel pair can be severed when its wrapped content gets inline formatting (the entity
  // tree splits the run, leaving each marker in a different textPlain). Drop any such stray
  // marker so a raw control char never leaks into rendered text, instead of showing garbage.
  const pushPlain = (s) => {
    s = s.replace(/[\x03\x04\x06\x07]/g, '');
    if(s) parts.push(richDocModel.createText(RichTextKind.PLAIN, {text: s}));
  };
  while((m = SENTINEL_RE.exec(text)) !== null) {
    if(m.index > last) {
      pushPlain(text.slice(last, m.index));
    }
    if(m[1] === FN_SENTINEL) {
      // Footnote reference: a superscript number that links to its definition (#fn-N), wrapped in an
      // anchor (#fnref-N) so the definition's back-link can jump here. N is a plain number — no inner
      // markdown — so building the RichText directly (not via parseMarkdown) can't sever the pair.
      const n = m[2];
      parts.push(richDocModel.createText(RichTextKind.ANCHOR, {
        name: 'fnref-' + n,
        text: richDocModel.createText(RichTextKind.SUPERSCRIPT, {
          text: richDocModel.createText(RichTextKind.URL, {
            url: '#fn-' + n,
            text: richDocModel.createText(RichTextKind.PLAIN, {text: n}),
            webpage_id: 0
          })
        })
      }));
    } else {
      // Parse the wrapped content so inline markdown inside <sub>/<sup>/<mark> (e.g. **bold**) is
      // rendered, not shown literally — the surrounding sentinel chars block parseMarkdown otherwise.
      parts.push(richDocModel.createText(SENTINEL_KIND[m[1]], {
        text: postProcessSentinels(entityModel, richDocModel, parseAndBuild(entityModel, richDocModel, m[2]))
      }));
    }
    last = m.index + m[0].length;
  }
  if(last < text.length) {
    pushPlain(text.slice(last));
  }
  if(parts.length === 0) return richDocModel.createText(RichTextKind.EMPTY);
  if(parts.length === 1) return parts[0];
  return richDocModel.createText(RichTextKind.CONCAT, {texts: parts});
}

function postProcessSentinels(entityModel, richDocModel, rt) {
  switch(richDocModel.textKind(rt)) {
    case RichTextKind.PLAIN:
      if(/[\x03\x04\x06\x07]/.test(rt.text)) {
        return splitOnSentinels(entityModel, richDocModel, rt.text);
      }
      return rt;
    case RichTextKind.CONCAT:
      return richDocModel.createText(RichTextKind.CONCAT, {
        texts: rt.texts.map((child) => postProcessSentinels(entityModel, richDocModel, child))
      });
    case RichTextKind.BOLD:
    case RichTextKind.ITALIC:
    case RichTextKind.UNDERLINE:
    case RichTextKind.STRIKE:
    case RichTextKind.FIXED:
    case RichTextKind.MARKED:
    case RichTextKind.SUBSCRIPT:
    case RichTextKind.SUPERSCRIPT:
    case RichTextKind.URL:
    case RichTextKind.EMAIL:
    case RichTextKind.PHONE:
    case RichTextKind.ANCHOR:
      return Object.assign({}, rt, {text: postProcessSentinels(entityModel, richDocModel, rt.text)});
    default:
      return rt;
  }
}

export default function inlineMarkdownToRichText(raw, refs, footnoteNumbers) {
  const entityModel = backend.model.entity;
  const richDocModel = backend.model.richDocument;
  if(!raw) return richDocModel.createText(RichTextKind.EMPTY);
  const trimmed = preprocess(raw, refs, footnoteNumbers).replace(/^\s+|\s+$/g, '');
  const built = parseAndBuild(entityModel, richDocModel, trimmed);
  return postProcessSentinels(entityModel, richDocModel, built);
}
