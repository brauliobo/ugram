import {ContactRequirementKind, PrivacyRuleKind} from '@backend/model/kinds.js';
import {PRIVACY_KEY_MAP} from './input/privacy.js';
import convertKeyToInputKey from '@helpers/string/convertKeyToInputKey';

const REVERSE_PRIVACY_KEY_MAP = Object.freeze(
  Object.fromEntries(Object.entries(PRIVACY_KEY_MAP).map(([kind, tl]) => [tl, kind]))
);
import autoDownload from '@/backends/shared/localSettings/autoDownload';
import getPrivacyRulesDetails from '@appManagers/utils/privacy/getPrivacyRulesDetails';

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

function setOptionalFlag(pFlags, key, value) {
  if(value) {
    pFlags[key] = true;
  } else {
    delete pFlags[key];
  }
}

function applyGlobalSettings(base, patch = {}) {
  const next = structuredClone(base);
  next.pFlags ??= {};
  if(patch.keepArchivedUnmuted !== undefined) {
    setOptionalFlag(next.pFlags, 'keep_archived_unmuted', patch.keepArchivedUnmuted);
  }
  if(patch.keepArchivedFolders !== undefined) {
    setOptionalFlag(next.pFlags, 'keep_archived_folders', patch.keepArchivedFolders);
  }
  if(patch.archiveAndMuteNonContacts !== undefined) {
    setOptionalFlag(next.pFlags, 'archive_and_mute_new_noncontact_peers', patch.archiveAndMuteNonContacts);
  }
  if(patch.hideReadMarks !== undefined) {
    setOptionalFlag(next.pFlags, 'hide_read_marks', patch.hideReadMarks);
  }
  if(patch.displayGiftsButton !== undefined) {
    setOptionalFlag(next.pFlags, 'display_gifts_button', patch.displayGiftsButton);
  }
  if(patch.newNonContactsRequirePremium !== undefined) {
    setOptionalFlag(next.pFlags, 'new_noncontact_peers_require_premium', patch.newNonContactsRequirePremium);
  }
  if(patch.noncontactPeersPaidStars !== undefined) {
    next.noncontact_peers_paid_stars = patch.noncontactPeersPaidStars;
  }
  if(patch.disallowedGifts !== undefined) {
    const disallowedPFlags = {};
    let hasAnyDisallow = false;
    for(const [flag, disallowed] of Object.entries(patch.disallowedGifts)) {
      if(disallowed) {
        disallowedPFlags[flag] = true;
        hasAnyDisallow = true;
      }
    }
    if(hasAnyDisallow) {
      next.disallowed_gifts = {
        _: 'disallowedGiftsSettings',
        pFlags: disallowedPFlags
      };
    } else {
      delete next.disallowed_gifts;
    }
  }
  return next;
}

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
  isPremiumRequiredForPm: (invitee) => !!invitee?.pFlags?.premium_required_for_pm,
  isPremiumWouldAllowInvite: (invitee) => !!invitee?.pFlags?.premium_would_allow_invite,
  toGlobalPrivacyDraft: (settings) => ({
    archiveAndMuteNonContacts: !!settings?.pFlags?.archive_and_mute_new_noncontact_peers,
    keepArchivedUnmuted: !!settings?.pFlags?.keep_archived_unmuted,
    keepArchivedFolders: !!settings?.pFlags?.keep_archived_folders,
    hideReadMarks: !!settings?.pFlags?.hide_read_marks,
    newNonContactsRequirePremium: !!settings?.pFlags?.new_noncontact_peers_require_premium,
    displayGiftsButton: !!settings?.pFlags?.display_gifts_button,
    noncontactPeersPaidStars: settings?.noncontact_peers_paid_stars,
    disallowedGifts: settings?.disallowed_gifts
  }),
  isGiftDisallowed: (settings, flag) => !!settings?.disallowed_gifts?.pFlags?.[flag],
  rulesDetails: (rules) => getPrivacyRulesDetails(rules),
  applyGlobalSettings,
  ...autoDownload,
  privacyKeyKind: (key) => {
    const raw = key?._;
    if(!raw) return undefined;
    const inputName = Object.hasOwn(REVERSE_PRIVACY_KEY_MAP, raw) ? raw : convertKeyToInputKey(raw);
    return Object.hasOwn(REVERSE_PRIVACY_KEY_MAP, inputName) ? REVERSE_PRIVACY_KEY_MAP[inputName] : undefined;
  },
  nonContactPaidStars: (settings) => settings?.noncontact_peers_paid_stars,
  autoDownloadLimits: (settings) => settings && {
    photoSize: settings.photo_size_max,
    videoSize: settings.video_size_max,
    fileSize: settings.file_size_max
  }
});
