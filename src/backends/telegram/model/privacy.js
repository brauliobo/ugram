import {ContactRequirementKind, PrivacyRuleKind} from '@backend/model/kinds.js';

const PRIVACY_RULE_MAP = Object.freeze({
  privacyValueAllowAll: PrivacyRuleKind.ALLOW_ALL,
  privacyValueAllowContacts: PrivacyRuleKind.ALLOW_CONTACTS,
  privacyValueAllowCloseFriends: PrivacyRuleKind.ALLOW_CLOSE_FRIENDS,
  privacyValueAllowUsers: PrivacyRuleKind.ALLOW_USERS,
  privacyValueAllowChatParticipants: PrivacyRuleKind.ALLOW_CHAT_PARTICIPANTS,
  privacyValueAllowBots: PrivacyRuleKind.ALLOW_BOTS,
  privacyValueDisallowAll: PrivacyRuleKind.DISALLOW_ALL,
  privacyValueDisallowUsers: PrivacyRuleKind.DISALLOW_USERS,
  privacyValueDisallowChatParticipants: PrivacyRuleKind.DISALLOW_CHAT_PARTICIPANTS,
  privacyValueDisallowBots: PrivacyRuleKind.DISALLOW_BOTS
});

const CONTACT_REQ_MAP = Object.freeze({
  requirementToContactEmpty: ContactRequirementKind.NONE,
  requirementToContactPremium: ContactRequirementKind.PREMIUM,
  requirementToContactPaidMessages: ContactRequirementKind.PAID_MESSAGES
});

export default Object.freeze({
  ruleKind: (rule) => (rule && PRIVACY_RULE_MAP[rule._]) || PrivacyRuleKind.UNKNOWN,
  contactRequirementKind: (req) => (req && CONTACT_REQ_MAP[req._]) || ContactRequirementKind.NONE,
  isArchiveAndMuteNonContacts: (settings) => !!settings?.pFlags?.archive_and_mute_new_noncontact_peers,
  isKeepArchivedUnmuted: (settings) => !!settings?.pFlags?.keep_archived_unmuted,
  isKeepArchivedFolders: (settings) => !!settings?.pFlags?.keep_archived_folders,
  isHideReadMarks: (settings) => !!settings?.pFlags?.hide_read_marks,
  isNewNonContactsRequirePremium: (settings) => !!settings?.pFlags?.new_noncontact_peers_require_premium,
  isDisplayGiftsButton: (settings) => !!settings?.pFlags?.display_gifts_button,
  isSensitiveEnabled: (contentSettings) => !!contentSettings?.pFlags?.sensitive_enabled,
  canChangeSensitive: (contentSettings) => !!contentSettings?.pFlags?.sensitive_can_change,
  isAutoDownloadDisabled: (settings) => !!settings?.pFlags?.disabled,
  isPremiumRequiredForPm: (invitee) => !!invitee?.pFlags?.premium_required_for_pm,
  isPremiumWouldAllowInvite: (invitee) => !!invitee?.pFlags?.premium_would_allow_invite
});
