export const STORY_PRIVACY_OPTIONS = [
  {value: 'everyone', label: 'PrivacySettingsController.Everbody'},
  {value: 'contacts', label: 'PrivacySettingsController.MyContacts'},
  {value: 'close_friends', label: 'CloseFriendsTooltipYou'},
  {value: 'nobody', label: 'PrivacySettingsController.Nobody'}
];

export function getStoryPrivacyType(story) {
  const flags = story?.pFlags || {};
  if(flags.public || story?.privacy?.some((rule) => rule._ === 'privacyValueAllowAll'))
    return 'everyone';
  if(flags.contacts || story?.privacy?.some((rule) => rule._ === 'privacyValueAllowContacts'))
    return 'contacts';
  if(flags.close_friends || story?.privacy?.some((rule) => rule._ === 'privacyValueAllowCloseFriends'))
    return 'close_friends';
  if(story?.privacy?.some((rule) => rule._ === 'privacyValueDisallowAll'))
    return 'nobody';
  return 'everyone';
}

export function getStoryPrivacyRules(type) {
  switch(type) {
    case 'contacts':
      return [{_: 'inputPrivacyValueAllowContacts'}];
    case 'close_friends':
      return [{_: 'inputPrivacyValueAllowCloseFriends'}];
    case 'nobody':
      return [{_: 'inputPrivacyValueDisallowAll'}];
    default:
      return [{_: 'inputPrivacyValueAllowAll'}];
  }
}
