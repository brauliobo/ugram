import backend from '@backend';
import {EntityKind, RichTextKind} from '@backend/model';
import wrapTextWithEntities from '@lib/richTextProcessor/wrapTextWithEntities';
import {encodeInlineMath} from '@helpers/math/mathMarker';

export default function wrapTelegramRichText(richText, options) {
  return wrapTextWithEntities(processRichText(richText, options));
}

function processRichText(richText, options) {
  const entityModel = backend.model.entity;
  const richDocModel = backend.model.richDocument;
  switch(richDocModel.textKind(richText)) {
    case RichTextKind.EMPTY:
      return entityModel.createTextWithEntities('', []);
    case RichTextKind.PLAIN:
      return entityModel.createTextWithEntities(richText.text, []);
    case RichTextKind.CONCAT: {
      let text = '';
      const entities = [];
      for(const part of richText.texts) {
        const partResult = processRichText(part, options);
        for(const entity of partResult.entities) {
          entities.push(Object.assign({}, entity, {offset: entity.offset + text.length}));
        }
        text += partResult.text;
      }
      return entityModel.createTextWithEntities(text, entities);
    }
    case RichTextKind.BOLD:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.BOLD, {offset, length}), options);
    case RichTextKind.ITALIC:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.ITALIC, {offset, length}), options);
    case RichTextKind.UNDERLINE:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.UNDERLINE, {offset, length}), options);
    case RichTextKind.STRIKE:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.STRIKE, {offset, length}), options);
    case RichTextKind.FIXED:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.CODE, {offset, length}), options);
    case RichTextKind.URL: {
      // fetchLong only returns a number for longs inside the safe-integer range — a bare truthy
      // check would take a stringified '0' for a real webpage
      const webPageId = richDocModel.mediaIds(richText)?.webPageId;
      const hasWebPage = !!webPageId && webPageId !== '0';
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.TEXT_URL, {
        offset,
        length,
        url: hasWebPage ?
          'tg://iv?url=' + encodeURIComponent(richText.url) :
          richText.url,
        safe: hasWebPage
      }), options);
    }
    case RichTextKind.EMAIL:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.EMAIL, {offset, length}), options);
    case RichTextKind.MARKED:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.HIGHLIGHT, {offset, length}), options);
    case RichTextKind.PHONE:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.PHONE, {offset, length}), options);
    case RichTextKind.MATH:
      // Carry inline math as a base64 marker (like master's markdown path) so the IV's
      // RichTextRenderer -> hydrateInlineMath() renders it with Temml. Consumers that want plain
      // text (e.g. reply/search summaries) decode the marker back to the raw LaTeX source.
      return entityModel.createTextWithEntities(encodeInlineMath(richText.source), []);
    case RichTextKind.IMAGE:
      return wrapEntity(richDocModel.createText(RichTextKind.PLAIN, {text: '\x01'}), (offset, length) => entityModel.create(EntityKind.CUSTOM_EMOJI, {
        customEmojiId: backend.model.media.customEmojiId(richText),
        offset,
        length,
        w: richText.w,
        h: richText.h
      }), options);
    case RichTextKind.CUSTOM_EMOJI:
      return wrapEntity(richDocModel.createText(RichTextKind.PLAIN, {text: richText.alt || '\x01'}), (offset, length) => entityModel.create(EntityKind.CUSTOM_EMOJI, {
        customEmojiId: backend.model.media.customEmojiId(richText),
        offset,
        length
      }), options);
    case RichTextKind.SPOILER:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.SPOILER, {offset, length}), options);
    case RichTextKind.MENTION:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.MENTION, {offset, length}), options);
    case RichTextKind.HASHTAG:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.HASHTAG, {offset, length}), options);
    case RichTextKind.BOT_COMMAND:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.BOT_COMMAND, {offset, length}), options);
    case RichTextKind.CASHTAG:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.CASHTAG, {offset, length}), options);
    case RichTextKind.AUTO_URL:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.URL, {offset, length}), options);
    case RichTextKind.AUTO_EMAIL:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.EMAIL, {offset, length}), options);
    case RichTextKind.AUTO_PHONE:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.PHONE, {offset, length}), options);
    case RichTextKind.BANK_CARD:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.BANK_CARD, {offset, length}), options);
    case RichTextKind.MENTION_NAME:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.MENTION_NAME, {
        offset,
        length,
        mentionPeerId: entityModel.mentionPeerId(richText)
      }), options);
    case RichTextKind.DATE:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.FORMATTED_DATE, {
        pFlags: richDocModel.dateFormatFlags(richText),
        offset,
        length,
        date: richText.date
      }), options);
    case RichTextKind.SUBSCRIPT:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.SUBSCRIPT, {offset, length}), options);
    case RichTextKind.SUPERSCRIPT:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.SUPERSCRIPT, {offset, length}), options);
    case RichTextKind.ANCHOR:
      return wrapEntity(richText.text, (offset, length) => entityModel.create(EntityKind.ANCHOR, {
        offset,
        length,
        name: (options?.randomId || '') + richText.name
      }), options);
    case RichTextKind.DIFF:
      // Normal rendering resolves a diff to its updated text. A dedicated diff
      // viewer can render old_text separately when that UI is implemented.
      return processRichText(richText.text, options);
    default:
      return entityModel.createTextWithEntities('', []);
  }
}

function wrapEntity(innerRichText, createEntity, options) {
  const innerResult = processRichText(innerRichText, options);
  const entity = createEntity(0, innerResult.text.length);
  return backend.model.entity.createTextWithEntities(innerResult.text, [entity, ...innerResult.entities]);
}
