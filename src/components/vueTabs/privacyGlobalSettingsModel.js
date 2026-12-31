import backend from '@backend';
import {PrivacyType} from '@components/privacySectionModel';

export const GIFT_TYPE_TOGGLES = [
  {flag: 'disallow_limited_stargifts', langKey: 'Privacy.GiftsTypeLimited'},
  {flag: 'disallow_unlimited_stargifts', langKey: 'Privacy.GiftsTypeUnlimited'},
  {flag: 'disallow_unique_stargifts', langKey: 'Privacy.GiftsTypeUnique'},
  {flag: 'disallow_stargifts_from_channels', langKey: 'Privacy.GiftsTypeChannel'},
  {flag: 'disallow_premium_gifts', langKey: 'Privacy.GiftsTypePremium'}
];
export function canHideReadTime(type, disallowedPeerIds) {
  return type !== PrivacyType.Everybody || disallowedPeerIds.length > 0;
}
export function createLastSeenSettingsDraft(settings) {
  return {
    hideReadTime: backend.model.privacy.isHideReadMarks(settings)
  };
}
export function applyLastSeenSettings(settings, draft, hideReadTime) {
  return backend.model.privacy.applyGlobalSettings(settings, {
    hideReadMarks: !!(draft.hideReadTime && hideReadTime)
  });
}
export function lastSeenSettingsEqual(settings, draft, hideReadTime) {
  return backend.model.privacy.isHideReadMarks(settings) === !!(draft.hideReadTime && hideReadTime);
}
export function createGiftsSettingsDraft(settings) {
  return {
    giftTypes: {
      disallow_limited_stargifts: !backend.model.privacy.isGiftDisallowed(settings, 'disallow_limited_stargifts'),
      disallow_unlimited_stargifts: !backend.model.privacy.isGiftDisallowed(settings, 'disallow_unlimited_stargifts'),
      disallow_unique_stargifts: !backend.model.privacy.isGiftDisallowed(settings, 'disallow_unique_stargifts'),
      disallow_stargifts_from_channels: !backend.model.privacy.isGiftDisallowed(settings, 'disallow_stargifts_from_channels'),
      disallow_premium_gifts: !backend.model.privacy.isGiftDisallowed(settings, 'disallow_premium_gifts')
    },
    showGiftsButton: backend.model.privacy.isDisplayGiftsButton(settings)
  };
}
export function applyGiftsSettings(settings, draft) {
  const disallowedGifts = {};
  GIFT_TYPE_TOGGLES.forEach(({flag}) => {
    disallowedGifts[flag] = !draft.giftTypes[flag];
  });
  return backend.model.privacy.applyGlobalSettings(settings, {
    displayGiftsButton: !!draft.showGiftsButton,
    disallowedGifts
  });
}
export function giftsSettingsEqual(settings, draft) {
  return GIFT_TYPE_TOGGLES.every(({flag}) => backend.model.privacy.isGiftDisallowed(settings, flag) === !draft.giftTypes[flag]) &&
    backend.model.privacy.isDisplayGiftsButton(settings) === draft.showGiftsButton;
}
