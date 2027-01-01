import {EntityKind} from '@backend/model/kinds.js';
import {userPeerId} from './values';

const EMPTY_FLAGS = Object.freeze({});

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
  inputMessageEntityMentionName: EntityKind.MENTION_NAME,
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
  messageEntityDiffReplace: EntityKind.DIFF_REPLACE,
  messageEntityBankCard: EntityKind.BANK_CARD,
  messageEntityImage: EntityKind.IMAGE
});

const KIND_TO_ENTITY_TL = Object.freeze({
  [EntityKind.BOLD]: 'messageEntityBold',
  [EntityKind.ITALIC]: 'messageEntityItalic',
  [EntityKind.UNDERLINE]: 'messageEntityUnderline',
  [EntityKind.STRIKE]: 'messageEntityStrike',
  [EntityKind.CODE]: 'messageEntityCode',
  [EntityKind.PRE]: 'messageEntityPre',
  [EntityKind.TEXT_URL]: 'messageEntityTextUrl',
  [EntityKind.URL]: 'messageEntityUrl',
  [EntityKind.MENTION]: 'messageEntityMention',
  [EntityKind.MENTION_NAME]: 'messageEntityMentionName',
  [EntityKind.HASHTAG]: 'messageEntityHashtag',
  [EntityKind.CASHTAG]: 'messageEntityCashtag',
  [EntityKind.BOT_COMMAND]: 'messageEntityBotCommand',
  [EntityKind.EMAIL]: 'messageEntityEmail',
  [EntityKind.PHONE]: 'messageEntityPhone',
  [EntityKind.SPOILER]: 'messageEntitySpoiler',
  [EntityKind.BLOCKQUOTE]: 'messageEntityBlockquote',
  [EntityKind.CUSTOM_EMOJI]: 'messageEntityCustomEmoji',
  [EntityKind.EMOJI]: 'messageEntityEmoji',
  [EntityKind.FORMATTED_DATE]: 'messageEntityFormattedDate',
  [EntityKind.TIMESTAMP]: 'messageEntityTimestamp',
  [EntityKind.HIGHLIGHT]: 'messageEntityHighlight',
  [EntityKind.ANCHOR]: 'messageEntityAnchor',
  [EntityKind.CARET]: 'messageEntityCaret',
  [EntityKind.LINEBREAK]: 'messageEntityLinebreak',
  [EntityKind.SUBSCRIPT]: 'messageEntitySubscript',
  [EntityKind.SUPERSCRIPT]: 'messageEntitySuperscript',
  [EntityKind.DIFF_INSERT]: 'messageEntityDiffInsert',
  [EntityKind.DIFF_DELETE]: 'messageEntityDiffDelete',
  [EntityKind.DIFF_REPLACE]: 'messageEntityDiffReplace',
  [EntityKind.BANK_CARD]: 'messageEntityBankCard',
  [EntityKind.IMAGE]: 'messageEntityImage'
});

function hasDateFormat(entity) {
  const p = entity?.pFlags;
  return !!(p && (p.relative || p.short_date || p.long_date || p.short_time || p.long_time || p.day_of_week));
}

function sameDateFormat(entity1, entity2) {
  const a = entity1?.pFlags;
  const b = entity2?.pFlags;
  if(a === b) return true;
  return !!a?.relative === !!b?.relative &&
    !!a?.short_date === !!b?.short_date &&
    !!a?.long_date === !!b?.long_date &&
    !!a?.short_time === !!b?.short_time &&
    !!a?.long_time === !!b?.long_time &&
    !!a?.day_of_week === !!b?.day_of_week;
}

function create(kind, {customEmojiId, userId, mentionPeerId, collapsed, ...fields} = {}) {
  const tl = KIND_TO_ENTITY_TL[kind];
  if(!tl) {
    throw new Error(`Unknown EntityKind: ${kind}`);
  }
  const entity = {_: tl, ...fields};
  if(customEmojiId !== undefined) entity.document_id = customEmojiId;
  if(userId !== undefined) entity.user_id = userId;
  if(mentionPeerId !== undefined) {
    entity.user_id = typeof mentionPeerId?.toUserId === 'function' ? mentionPeerId.toUserId() : mentionPeerId;
  }
  if(collapsed) {
    entity.pFlags = {...entity.pFlags, collapsed: true};
  }
  return entity;
}

export default Object.freeze({
  kind: (entity) => (entity && ENTITY_KIND_MAP[entity._]) || EntityKind.UNKNOWN,
  isRelativeDate: (entity) => !!entity?.pFlags?.relative,
  isShortDate: (entity) => !!entity?.pFlags?.short_date,
  isLongDate: (entity) => !!entity?.pFlags?.long_date,
  isShortTime: (entity) => !!entity?.pFlags?.short_time,
  isLongTime: (entity) => !!entity?.pFlags?.long_time,
  isDayOfWeek: (entity) => !!entity?.pFlags?.day_of_week,
  isCollapsed: (entity) => !!entity?.pFlags?.collapsed,
  hasDateFormat,
  dateFormatFlags: (entity) => entity?.pFlags || EMPTY_FLAGS,
  sameDateFormat,
  isInPassMap: (passEntities, entity, kind) => !!(passEntities && (passEntities[kind] || (entity && passEntities[entity._]))),
  create,
  createTextWithEntities: (text = '', entities = []) => ({_: 'textWithEntities', text, entities}),
  expandBlockquotes: (entities = []) => entities.map((entity) => entity?._ === 'messageEntityBlockquote' ? {
    ...entity,
    pFlags: {...entity.pFlags, collapsed: undefined}
  } : entity),
  replacedText: (entity) => entity?.old_text,
  mentionPeerId: (entity) => userPeerId(entity?.user_id)
});
