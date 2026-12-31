import {PrivacyKeyKind, PrivacyRuleInputKind} from '@backend/model/input.js';

const PRIVACY_KEY_MAP = Object.freeze({
  [PrivacyKeyKind.STATUS_TIMESTAMP]: 'inputPrivacyKeyStatusTimestamp',
  [PrivacyKeyKind.CHAT_INVITE]: 'inputPrivacyKeyChatInvite',
  [PrivacyKeyKind.PHONE_CALL]: 'inputPrivacyKeyPhoneCall',
  [PrivacyKeyKind.PHONE_P2P]: 'inputPrivacyKeyPhoneP2P',
  [PrivacyKeyKind.FORWARDS]: 'inputPrivacyKeyForwards',
  [PrivacyKeyKind.PROFILE_PHOTO]: 'inputPrivacyKeyProfilePhoto',
  [PrivacyKeyKind.PHONE_NUMBER]: 'inputPrivacyKeyPhoneNumber',
  [PrivacyKeyKind.ADDED_BY_PHONE]: 'inputPrivacyKeyAddedByPhone',
  [PrivacyKeyKind.VOICE_MESSAGES]: 'inputPrivacyKeyVoiceMessages',
  [PrivacyKeyKind.ABOUT]: 'inputPrivacyKeyAbout',
  [PrivacyKeyKind.BIRTHDAY]: 'inputPrivacyKeyBirthday',
  [PrivacyKeyKind.STAR_GIFTS_AUTO_SAVE]: 'inputPrivacyKeyStarGiftsAutoSave',
  [PrivacyKeyKind.NO_PAID_MESSAGES]: 'inputPrivacyKeyNoPaidMessages',
  [PrivacyKeyKind.SAVED_MUSIC]: 'inputPrivacyKeySavedMusic'
});

const PRIVACY_RULE_MAP = Object.freeze({
  [PrivacyRuleInputKind.ALLOW_ALL]: 'inputPrivacyValueAllowAll',
  [PrivacyRuleInputKind.ALLOW_CONTACTS]: 'inputPrivacyValueAllowContacts',
  [PrivacyRuleInputKind.ALLOW_CLOSE_FRIENDS]: 'inputPrivacyValueAllowCloseFriends',
  [PrivacyRuleInputKind.ALLOW_USERS]: 'inputPrivacyValueAllowUsers',
  [PrivacyRuleInputKind.ALLOW_CHAT_PARTICIPANTS]: 'inputPrivacyValueAllowChatParticipants',
  [PrivacyRuleInputKind.ALLOW_BOTS]: 'inputPrivacyValueAllowBots',
  [PrivacyRuleInputKind.DISALLOW_ALL]: 'inputPrivacyValueDisallowAll',
  [PrivacyRuleInputKind.DISALLOW_USERS]: 'inputPrivacyValueDisallowUsers',
  [PrivacyRuleInputKind.DISALLOW_CHAT_PARTICIPANTS]: 'inputPrivacyValueDisallowChatParticipants',
  [PrivacyRuleInputKind.DISALLOW_BOTS]: 'inputPrivacyValueDisallowBots'
});

export function privacyKey(kind) {
  const _ = PRIVACY_KEY_MAP[kind];
  if(!_) {
    throw new Error(`Unknown privacy key kind: ${kind}`);
  }
  return {_};
}

export function privacyRule(spec) {
  const kind = typeof spec === 'string' ? spec : spec?.kind;
  const _ = PRIVACY_RULE_MAP[kind];
  if(!_) {
    throw new Error(`Unknown privacy rule kind: ${kind}`);
  }
  if(kind === PrivacyRuleInputKind.ALLOW_USERS || kind === PrivacyRuleInputKind.DISALLOW_USERS) {
    return {_, users: spec.users || []};
  }
  if(kind === PrivacyRuleInputKind.ALLOW_CHAT_PARTICIPANTS || kind === PrivacyRuleInputKind.DISALLOW_CHAT_PARTICIPANTS) {
    return {_, chats: spec.chats || []};
  }
  return {_};
}
