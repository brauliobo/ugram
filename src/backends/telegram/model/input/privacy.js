import {PrivacyKeyKind, PrivacyRuleInputKind} from '@backend/model/input.js';

export const PRIVACY_KEY_MAP = Object.freeze({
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

export function toTelegramPrivacyKey(kind) {
  if(!Object.hasOwn(PRIVACY_KEY_MAP, kind)) {
    throw new Error(`Unknown privacy key kind: ${String(kind)}`);
  }
  return PRIVACY_KEY_MAP[kind];
}

export function privacyKey(kind) {
  return {_: toTelegramPrivacyKey(kind)};
}

export function privacyRule(spec) {
  const kind = typeof spec === 'string' ? spec : spec?.kind;
  const _ = PRIVACY_RULE_MAP[kind];
  if(!_) {
    throw new Error(`Unknown privacy rule kind: ${kind}`);
  }
  if(kind === PrivacyRuleInputKind.ALLOW_USERS || kind === PrivacyRuleInputKind.DISALLOW_USERS) {
    return {_, users: spec.peerIds || []};
  }
  if(kind === PrivacyRuleInputKind.ALLOW_CHAT_PARTICIPANTS || kind === PrivacyRuleInputKind.DISALLOW_CHAT_PARTICIPANTS) {
    return {_, chats: spec.chats || []};
  }
  return {_};
}

export function globalPrivacySettings(draft = {}) {
  const out = {
    _: 'globalPrivacySettings',
    pFlags: {
      archive_and_mute_new_noncontact_peers: draft.archiveAndMuteNonContacts || undefined,
      keep_archived_unmuted: draft.keepArchivedUnmuted || undefined,
      keep_archived_folders: draft.keepArchivedFolders || undefined,
      hide_read_marks: draft.hideReadMarks || undefined,
      new_noncontact_peers_require_premium: draft.newNonContactsRequirePremium || undefined,
      display_gifts_button: draft.displayGiftsButton || undefined
    }
  };
  if(draft.noncontactPeersPaidStars !== undefined) {
    out.noncontact_peers_paid_stars = draft.noncontactPeersPaidStars;
  }
  if(draft.disallowedGifts !== undefined) {
    out.disallowed_gifts = draft.disallowedGifts;
  }
  return out;
}
