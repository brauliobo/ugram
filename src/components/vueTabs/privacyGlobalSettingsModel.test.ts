import type {GlobalPrivacySettings} from '@layer';
import PrivacyType from '@appManagers/utils/privacy/privacyType';
import {
  applyGiftsSettings,
  applyLastSeenSettings,
  canHideReadTime,
  createGiftsSettingsDraft,
  createLastSeenSettingsDraft,
  giftsSettingsEqual,
  lastSeenSettingsEqual
} from '@components/vueTabs/privacyGlobalSettingsModel';

const settings: GlobalPrivacySettings = {
  _: 'globalPrivacySettings',
  pFlags: {
    hide_read_marks: true,
    display_gifts_button: true
  },
  disallowed_gifts: {
    _: 'disallowedGiftsSettings',
    pFlags: {
      disallow_unique_stargifts: true
    }
  }
};

describe('privacy global settings model', () => {
  it('gates hide read time by the selected last-seen rule and exceptions', () => {
    expect(canHideReadTime(PrivacyType.Everybody, [])).toBe(false);
    expect(canHideReadTime(PrivacyType.Everybody, [{} as PeerId])).toBe(true);
    expect(canHideReadTime(PrivacyType.Contacts, [])).toBe(true);

    const draft = createLastSeenSettingsDraft(settings);
    expect(lastSeenSettingsEqual(settings, draft, false)).toBe(false);
    expect(applyLastSeenSettings(settings, draft, false).pFlags.hide_read_marks).toBeUndefined();
    expect(applyLastSeenSettings(settings, draft, true).pFlags.hide_read_marks).toBe(true);
  });

  it('preserves gift type and gift button flags immutably', () => {
    const draft = createGiftsSettingsDraft(settings);
    expect(draft.giftTypes.disallow_unique_stargifts).toBe(false);
    expect(draft.giftTypes.disallow_limited_stargifts).toBe(true);
    expect(draft.showGiftsButton).toBe(true);
    expect(giftsSettingsEqual(settings, draft)).toBe(true);

    draft.giftTypes.disallow_limited_stargifts = false;
    draft.showGiftsButton = false;
    const next = applyGiftsSettings(settings, draft);

    expect(next).not.toBe(settings);
    expect(next.disallowed_gifts?.pFlags.disallow_limited_stargifts).toBe(true);
    expect(next.disallowed_gifts?.pFlags.disallow_unique_stargifts).toBe(true);
    expect(next.pFlags.display_gifts_button).toBeUndefined();
    expect(settings.disallowed_gifts?.pFlags.disallow_limited_stargifts).toBeUndefined();
  });
});
