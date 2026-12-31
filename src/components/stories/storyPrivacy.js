import backend from '@backend';
import {PrivacyRuleInputKind, PrivacyRuleKind} from '@backend/model';

export const STORY_PRIVACY_OPTIONS = [
  {value: 'everyone', label: 'PrivacySettingsController.Everbody'},
  {value: 'contacts', label: 'PrivacySettingsController.MyContacts'},
  {value: 'close_friends', label: 'CloseFriendsTooltipYou'},
  {value: 'nobody', label: 'PrivacySettingsController.Nobody'}
];

export function getStoryPrivacyType(story) {
  if(backend.model.story.isPublic(story) || story?.privacy?.some((rule) => backend.model.privacy.ruleKind(rule) === PrivacyRuleKind.ALLOW_ALL)) {
    return 'everyone';
  }
  if(backend.model.story.isContacts(story) || story?.privacy?.some((rule) => backend.model.privacy.ruleKind(rule) === PrivacyRuleKind.ALLOW_CONTACTS)) {
    return 'contacts';
  }
  if(backend.model.story.isCloseFriends(story) || story?.privacy?.some((rule) => backend.model.privacy.ruleKind(rule) === PrivacyRuleKind.ALLOW_CLOSE_FRIENDS)) {
    return 'close_friends';
  }
  if(story?.privacy?.some((rule) => backend.model.privacy.ruleKind(rule) === PrivacyRuleKind.DISALLOW_ALL)) {
    return 'nobody';
  }
  return 'everyone';
}

export function getStoryPrivacyRules(type) {
  switch(type) {
    case 'contacts':
      return [backend.model.input.privacyRule(PrivacyRuleInputKind.ALLOW_CONTACTS)];
    case 'close_friends':
      return [backend.model.input.privacyRule(PrivacyRuleInputKind.ALLOW_CLOSE_FRIENDS)];
    case 'nobody':
      return [backend.model.input.privacyRule(PrivacyRuleInputKind.DISALLOW_ALL)];
    default:
      return [backend.model.input.privacyRule(PrivacyRuleInputKind.ALLOW_ALL)];
  }
}
