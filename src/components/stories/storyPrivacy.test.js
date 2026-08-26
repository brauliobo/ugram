import {describe, expect, it} from 'vitest';
import {getStoryPrivacyRules, getStoryPrivacyType} from '@components/stories/storyPrivacy';

describe('story privacy helpers', () => {
  it('maps story privacy flags and rules to editor options', () => {
    expect(getStoryPrivacyType({pFlags: {contacts: true}})).toBe('contacts');
    expect(getStoryPrivacyType({privacy: [{_: 'privacyValueAllowCloseFriends'}]})).toBe('close_friends');
    expect(getStoryPrivacyType({privacy: [{_: 'privacyValueDisallowAll'}]})).toBe('nobody');
  });

  it('creates input privacy rules for each editor option', () => {
    expect(getStoryPrivacyRules('everyone')).toEqual([{_: 'inputPrivacyValueAllowAll'}]);
    expect(getStoryPrivacyRules('contacts')).toEqual([{_: 'inputPrivacyValueAllowContacts'}]);
    expect(getStoryPrivacyRules('close_friends')).toEqual([{_: 'inputPrivacyValueAllowCloseFriends'}]);
    expect(getStoryPrivacyRules('nobody')).toEqual([{_: 'inputPrivacyValueDisallowAll'}]);
  });
});
