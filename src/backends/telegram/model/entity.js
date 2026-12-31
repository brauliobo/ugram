import {EntityKind} from '@backend/model/kinds.js';

const ENTITY_KIND_MAP = Object.freeze({
  messageEntityBold: EntityKind.BOLD,
  messageEntityItalic: EntityKind.ITALIC,
  messageEntityUnderline: EntityKind.UNDERLINE,
  messageEntityStrike: EntityKind.STRIKE,
  messageEntityCode: EntityKind.CODE,
  messageEntityPre: EntityKind.PRE,
  messageEntityTextUrl: EntityKind.TEXT_URL,
  messageEntityUrl: EntityKind.URL,
  messageEntityMention: EntityKind.MENTION,
  messageEntityMentionName: EntityKind.MENTION_NAME,
  messageEntityHashtag: EntityKind.HASHTAG,
  messageEntityCashtag: EntityKind.CASHTAG,
  messageEntityBotCommand: EntityKind.BOT_COMMAND,
  messageEntityEmail: EntityKind.EMAIL,
  messageEntityPhone: EntityKind.PHONE,
  messageEntitySpoiler: EntityKind.SPOILER,
  messageEntityBlockquote: EntityKind.BLOCKQUOTE,
  messageEntityCustomEmoji: EntityKind.CUSTOM_EMOJI,
  messageEntityEmoji: EntityKind.EMOJI,
  messageEntityFormattedDate: EntityKind.FORMATTED_DATE,
  messageEntityTimestamp: EntityKind.TIMESTAMP,
  messageEntityHighlight: EntityKind.HIGHLIGHT,
  messageEntityAnchor: EntityKind.ANCHOR,
  messageEntityCaret: EntityKind.CARET,
  messageEntityLinebreak: EntityKind.LINEBREAK,
  messageEntitySubscript: EntityKind.SUBSCRIPT,
  messageEntitySuperscript: EntityKind.SUPERSCRIPT,
  messageEntityDiffInsert: EntityKind.DIFF_INSERT,
  messageEntityDiffDelete: EntityKind.DIFF_DELETE,
  messageEntityDiffReplace: EntityKind.DIFF_REPLACE
});

export default Object.freeze({
  kind: (entity) => (entity && ENTITY_KIND_MAP[entity._]) || EntityKind.UNKNOWN,
  isRelativeDate: (entity) => !!entity?.pFlags?.relative,
  isShortDate: (entity) => !!entity?.pFlags?.short_date,
  isLongDate: (entity) => !!entity?.pFlags?.long_date,
  isShortTime: (entity) => !!entity?.pFlags?.short_time,
  isLongTime: (entity) => !!entity?.pFlags?.long_time,
  isDayOfWeek: (entity) => !!entity?.pFlags?.day_of_week,
  isCollapsed: (entity) => !!entity?.pFlags?.collapsed
});
