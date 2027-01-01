import {BusinessBotRight, ChatRight} from '@backend/model/kinds.js';

export const CHAT_RIGHT_TO_TL = Object.freeze({
  [ChatRight.VIEW_MESSAGES]: 'view_messages',
  [ChatRight.SEND_MESSAGES]: 'send_messages',
  [ChatRight.SEND_TEXT]: 'send_plain',
  [ChatRight.SEND_MEDIA]: 'send_media',
  [ChatRight.SEND_PHOTOS]: 'send_photos',
  [ChatRight.SEND_VIDEOS]: 'send_videos',
  [ChatRight.SEND_ROUND_VIDEOS]: 'send_roundvideos',
  [ChatRight.SEND_AUDIOS]: 'send_audios',
  [ChatRight.SEND_VOICES]: 'send_voices',
  [ChatRight.SEND_DOCUMENTS]: 'send_docs',
  [ChatRight.SEND_STICKERS]: 'send_stickers',
  [ChatRight.SEND_GIFS]: 'send_gifs',
  [ChatRight.SEND_GAMES]: 'send_games',
  [ChatRight.SEND_INLINE]: 'send_inline',
  [ChatRight.EMBED_LINKS]: 'embed_links',
  [ChatRight.SEND_POLLS]: 'send_polls',
  [ChatRight.SEND_REACTIONS]: 'send_reactions',
  [ChatRight.CHANGE_INFO]: 'change_info',
  [ChatRight.INVITE_USERS]: 'invite_users',
  [ChatRight.PIN_MESSAGES]: 'pin_messages',
  [ChatRight.MANAGE_TOPICS]: 'manage_topics',
  [ChatRight.EDIT_RANK]: 'edit_rank',
  [ChatRight.MANAGE_LINKED_PEERS]: 'manage_linked_peers',
  [ChatRight.POST_MESSAGES]: 'post_messages',
  [ChatRight.EDIT_MESSAGES]: 'edit_messages',
  [ChatRight.DELETE_MESSAGES]: 'delete_messages',
  [ChatRight.BAN_USERS]: 'ban_users',
  [ChatRight.ADD_ADMINS]: 'add_admins',
  [ChatRight.ANONYMOUS]: 'anonymous',
  [ChatRight.MANAGE_CALL]: 'manage_call',
  [ChatRight.OTHER]: 'other',
  [ChatRight.POST_STORIES]: 'post_stories',
  [ChatRight.EDIT_STORIES]: 'edit_stories',
  [ChatRight.DELETE_STORIES]: 'delete_stories',
  [ChatRight.MANAGE_DIRECT_MESSAGES]: 'manage_direct_messages',
  [ChatRight.MANAGE_RANKS]: 'manage_ranks',
  [ChatRight.MANAGE_WELCOME_MESSAGES]: 'manage_welcome_messages',
  [ChatRight.JUST_ADMIN]: 'just_admin',
  [ChatRight.INVITE_LINKS]: 'invite_links',
  [ChatRight.CHANGE_PERMISSIONS]: 'change_permissions',
  [ChatRight.VIEW_PARTICIPANTS]: 'view_participants',
  [ChatRight.TOGGLE_FORUM]: 'toggle_forum',
  [ChatRight.CHANGE_TYPE]: 'change_type',
  [ChatRight.DELETE_CHAT]: 'delete_chat',
  [ChatRight.CREATE_GIVEAWAY]: 'create_giveaway'
});

export const TL_TO_CHAT_RIGHT = Object.freeze(
  Object.fromEntries(Object.entries(CHAT_RIGHT_TO_TL).map(([neutral, tl]) => [tl, neutral]))
);

export const BUSINESS_BOT_RIGHT_TO_TL = Object.freeze({
  [BusinessBotRight.REPLY]: 'reply',
  [BusinessBotRight.READ_MESSAGES]: 'read_messages',
  [BusinessBotRight.DELETE_SENT_MESSAGES]: 'delete_sent_messages',
  [BusinessBotRight.DELETE_RECEIVED_MESSAGES]: 'delete_received_messages',
  [BusinessBotRight.EDIT_NAME]: 'edit_name',
  [BusinessBotRight.EDIT_BIO]: 'edit_bio',
  [BusinessBotRight.EDIT_PROFILE_PHOTO]: 'edit_profile_photo',
  [BusinessBotRight.EDIT_USERNAME]: 'edit_username',
  [BusinessBotRight.VIEW_GIFTS]: 'view_gifts',
  [BusinessBotRight.SELL_GIFTS]: 'sell_gifts',
  [BusinessBotRight.CHANGE_GIFT_SETTINGS]: 'change_gift_settings',
  [BusinessBotRight.TRANSFER_AND_UPGRADE_GIFTS]: 'transfer_and_upgrade_gifts',
  [BusinessBotRight.TRANSFER_STARS]: 'transfer_stars',
  [BusinessBotRight.MANAGE_STORIES]: 'manage_stories'
});

export function toTelegramRight(right) {
  if(!Object.hasOwn(CHAT_RIGHT_TO_TL, right)) {
    throw new Error(`Unknown chat right: ${String(right)}`);
  }
  return CHAT_RIGHT_TO_TL[right];
}

export function fromTelegramRight(tlFlag) {
  if(!Object.hasOwn(TL_TO_CHAT_RIGHT, tlFlag)) {
    throw new Error(`Unknown Telegram chat right flag: ${String(tlFlag)}`);
  }
  return TL_TO_CHAT_RIGHT[tlFlag];
}

export function toTelegramBusinessBotRight(right) {
  if(!Object.hasOwn(BUSINESS_BOT_RIGHT_TO_TL, right)) {
    throw new Error(`Unknown business bot right: ${String(right)}`);
  }
  return BUSINESS_BOT_RIGHT_TO_TL[right];
}

export function mapRightFlagsToTelegram(flags, convert = toTelegramRight) {
  const pFlags = {};
  for(const [key, value] of Object.entries(flags)) {
    if(value !== undefined) {
      pFlags[convert(key)] = value;
    }
  }
  return pFlags;
}

export function mapRightFlagsFromTelegram(pFlags) {
  const out = {};
  for(const [key, value] of Object.entries(pFlags)) {
    out[fromTelegramRight(key)] = value;
  }
  return out;
}

export function fromAdminRights(rights) {
  return rights && {kind: 'admin', flags: mapRightFlagsFromTelegram(rights.pFlags)};
}

export function fromRestrictions(rights) {
  return rights && {kind: 'restrictions', flags: mapRightFlagsFromTelegram(rights.pFlags), untilDate: rights.until_date};
}

export function toAdminRights(rights) {
  return rights && {_: 'chatAdminRights', pFlags: mapRightFlagsToTelegram(rights.flags)};
}

export function toRestrictions(rights) {
  return rights && {_: 'chatBannedRights', pFlags: mapRightFlagsToTelegram(rights.flags), until_date: rights.untilDate};
}
