import {RichBlockKind, RichListItemKind, RichTextKind} from '@backend/model/kinds.js';

const BLOCK_KIND_MAP = Object.freeze({
  pageBlockTitle: RichBlockKind.TITLE,
  pageBlockSubtitle: RichBlockKind.SUBTITLE,
  pageBlockAuthorDate: RichBlockKind.AUTHOR_DATE,
  pageBlockHeader: RichBlockKind.HEADER,
  pageBlockSubheader: RichBlockKind.SUBHEADER,
  pageBlockKicker: RichBlockKind.KICKER,
  pageBlockHeading1: RichBlockKind.HEADING_1,
  pageBlockHeading2: RichBlockKind.HEADING_2,
  pageBlockHeading3: RichBlockKind.HEADING_3,
  pageBlockHeading4: RichBlockKind.HEADING_4,
  pageBlockHeading5: RichBlockKind.HEADING_5,
  pageBlockHeading6: RichBlockKind.HEADING_6,
  pageBlockParagraph: RichBlockKind.PARAGRAPH,
  pageBlockPreformatted: RichBlockKind.PREFORMATTED,
  pageBlockFooter: RichBlockKind.FOOTER,
  pageBlockDivider: RichBlockKind.DIVIDER,
  pageBlockAnchor: RichBlockKind.ANCHOR,
  pageBlockList: RichBlockKind.LIST,
  pageBlockOrderedList: RichBlockKind.ORDERED_LIST,
  pageBlockBlockquote: RichBlockKind.BLOCKQUOTE,
  pageBlockBlockquoteBlocks: RichBlockKind.BLOCKQUOTE_BLOCKS,
  pageBlockPullquote: RichBlockKind.PULLQUOTE,
  pageBlockPhoto: RichBlockKind.PHOTO,
  pageBlockVideo: RichBlockKind.VIDEO,
  pageBlockAudio: RichBlockKind.AUDIO,
  pageBlockCover: RichBlockKind.COVER,
  pageBlockEmbed: RichBlockKind.EMBED,
  pageBlockEmbedPost: RichBlockKind.EMBED_POST,
  pageBlockCollage: RichBlockKind.COLLAGE,
  pageBlockSlideshow: RichBlockKind.SLIDESHOW,
  pageBlockChannel: RichBlockKind.CHANNEL,
  pageBlockRelatedArticles: RichBlockKind.RELATED_ARTICLES,
  pageBlockMap: RichBlockKind.MAP,
  pageBlockTable: RichBlockKind.TABLE,
  pageBlockDetails: RichBlockKind.DETAILS,
  pageBlockMath: RichBlockKind.MATH,
  pageBlockThinking: RichBlockKind.THINKING,
  pageBlockUnsupported: RichBlockKind.UNSUPPORTED
});

const KIND_TO_BLOCK_TL = Object.freeze(
  Object.fromEntries(Object.entries(BLOCK_KIND_MAP).map(([tl, kind]) => [kind, tl]))
);

const TEXT_KIND_MAP = Object.freeze({
  textEmpty: RichTextKind.EMPTY,
  textPlain: RichTextKind.PLAIN,
  textBold: RichTextKind.BOLD,
  textItalic: RichTextKind.ITALIC,
  textUnderline: RichTextKind.UNDERLINE,
  textStrike: RichTextKind.STRIKE,
  textFixed: RichTextKind.FIXED,
  textUrl: RichTextKind.URL,
  textEmail: RichTextKind.EMAIL,
  textConcat: RichTextKind.CONCAT,
  textSubscript: RichTextKind.SUBSCRIPT,
  textSuperscript: RichTextKind.SUPERSCRIPT,
  textMarked: RichTextKind.MARKED,
  textPhone: RichTextKind.PHONE,
  textImage: RichTextKind.IMAGE,
  textAnchor: RichTextKind.ANCHOR,
  textSpoiler: RichTextKind.SPOILER,
  textCustomEmoji: RichTextKind.CUSTOM_EMOJI,
  textMath: RichTextKind.MATH,
  textDiff: RichTextKind.DIFF,
  textDate: RichTextKind.DATE,
  textMention: RichTextKind.MENTION,
  textMentionName: RichTextKind.MENTION_NAME,
  textHashtag: RichTextKind.HASHTAG,
  textCashtag: RichTextKind.CASHTAG,
  textBotCommand: RichTextKind.BOT_COMMAND,
  textBankCard: RichTextKind.BANK_CARD,
  textAutoUrl: RichTextKind.AUTO_URL,
  textAutoEmail: RichTextKind.AUTO_EMAIL,
  textAutoPhone: RichTextKind.AUTO_PHONE
});

const KIND_TO_TEXT_TL = Object.freeze(
  Object.fromEntries(Object.entries(TEXT_KIND_MAP).map(([tl, kind]) => [kind, tl]))
);

const LIST_ITEM_KIND_MAP = Object.freeze({
  pageListItemText: RichListItemKind.TEXT,
  pageListItemBlocks: RichListItemKind.BLOCKS,
  pageListOrderedItemText: RichListItemKind.ORDERED_TEXT,
  pageListOrderedItemBlocks: RichListItemKind.ORDERED_BLOCKS
});

const KIND_TO_LIST_ITEM_TL = Object.freeze(
  Object.fromEntries(Object.entries(LIST_ITEM_KIND_MAP).map(([tl, kind]) => [kind, tl]))
);

function createText(kind, fields) {
  const tl = KIND_TO_TEXT_TL[kind];
  if(!tl) {
    throw new Error(`Unknown RichTextKind: ${kind}`);
  }
  if(!fields) return {_: tl};
  const {webPageId, ...rest} = fields;
  return webPageId === undefined ? {_: tl, ...rest} : {_: tl, ...rest, webpage_id: webPageId};
}

function createBlock(kind, fields) {
  const tl = KIND_TO_BLOCK_TL[kind];
  if(!tl) {
    throw new Error(`Unknown RichBlockKind: ${kind}`);
  }
  if(!fields) return {_: tl};
  const {flags, ...rest} = fields;
  const out = Object.assign({_: tl}, rest);
  if(flags !== undefined) {
    out.pFlags = flags;
  }
  return out;
}

function createListItem(kind, options = {}) {
  const tl = KIND_TO_LIST_ITEM_TL[kind];
  if(!tl) {
    throw new Error(`Unknown RichListItemKind: ${kind}`);
  }
  let pFlags;
  if(options.copyFlagsFrom) {
    pFlags = options.copyFlagsFrom.pFlags || {};
  } else {
    pFlags = {};
    if(options.checkbox) pFlags.checkbox = true;
    if(options.checked) pFlags.checked = true;
  }
  const item = {_: tl, pFlags};
  if(options.num !== undefined) item.num = options.num;
  if(options.text !== undefined) item.text = options.text;
  if(options.blocks !== undefined) item.blocks = options.blocks;
  return item;
}

function createTableCell({text, header, align} = {}) {
  const pFlags = {};
  if(header) pFlags.header = true;
  if(align === 'center') pFlags.align_center = true;
  else if(align === 'right') pFlags.align_right = true;
  const cell = {_: 'pageTableCell', pFlags};
  if(text) cell.text = text;
  return cell;
}

function createPage({rtl, part, url = '', blocks = [], photos = [], documents = [], views} = {}) {
  const pFlags = {};
  if(rtl !== undefined) pFlags.rtl = rtl;
  if(part !== undefined) pFlags.part = part;
  const page = {
    _: 'page',
    pFlags,
    url,
    blocks,
    photos,
    documents
  };
  if(views !== undefined) page.views = views;
  return page;
}

function createAudioMessage({id, document, peerId}) {
  const numericId = Number(id) || 0;
  return {
    _: 'message',
    id: numericId,
    peer_id: {_: 'peerUser', user_id: 0},
    date: 0,
    message: '',
    media: {_: 'messageMediaDocument', document, pFlags: {}},
    pFlags: {},
    mid: numericId,
    peerId
  };
}

export default Object.freeze({
  blockKind: (block) => (block && BLOCK_KIND_MAP[block._]) || RichBlockKind.UNKNOWN,
  blockTypeName: (block) => block?._ || 'unknown',
  textKind: (text) => (text && TEXT_KIND_MAP[text._]) || RichTextKind.UNKNOWN,
  listItemKind: (item) => (item && LIST_ITEM_KIND_MAP[item._]) || RichListItemKind.UNKNOWN,
  isRtl: (page) => !!page?.pFlags?.rtl,
  isPart: (doc) => !!doc?.pFlags?.part,
  isFullWidth: (block) => !!block?.pFlags?.full_width,
  isAllowScrolling: (block) => !!block?.pFlags?.allow_scrolling,
  isBordered: (block) => !!block?.pFlags?.bordered,
  isStriped: (block) => !!block?.pFlags?.striped,
  isOpen: (block) => !!block?.pFlags?.open,
  isReversed: (block) => !!block?.pFlags?.reversed,
  isCellHeader: (cell) => !!cell?.pFlags?.header,
  isCellAlignCenter: (cell) => !!cell?.pFlags?.align_center,
  isCellAlignRight: (cell) => !!cell?.pFlags?.align_right,
  isCellValignMiddle: (cell) => !!cell?.pFlags?.valign_middle,
  isCellValignBottom: (cell) => !!cell?.pFlags?.valign_bottom,
  isListItemCheckbox: (item) => !!item?.pFlags?.checkbox,
  isListItemChecked: (item) => !!item?.pFlags?.checked,
  dateFormatFlags: (textNode) => textNode?.pFlags,
  createText,
  createBlock,
  createListItem,
  createTableRow: (cells) => ({_: 'pageTableRow', cells}),
  createTableCell,
  createPage,
  createAudioMessage,
  mediaIds: (block) => block && {
    photoId: block.photo_id,
    videoId: block.video_id,
    audioId: block.audio_id,
    posterPhotoId: block.poster_photo_id,
    webPageId: block.webpage_id
  },
  publishedAt: (block) => block?.published_date
});
