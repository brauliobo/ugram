import type {DisallowedGiftsSettings, GlobalPrivacySettings} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import PrivacyType from '@appManagers/utils/privacy/privacyType';

export type GiftTypeFlag = keyof DisallowedGiftsSettings['pFlags'];

export const GIFT_TYPE_TOGGLES: ReadonlyArray<{flag: GiftTypeFlag, langKey: LangPackKey}> = [
  {flag: 'disallow_limited_stargifts', langKey: 'Privacy.GiftsTypeLimited'},
  {flag: 'disallow_unlimited_stargifts', langKey: 'Privacy.GiftsTypeUnlimited'},
  {flag: 'disallow_unique_stargifts', langKey: 'Privacy.GiftsTypeUnique'},
  {flag: 'disallow_stargifts_from_channels', langKey: 'Privacy.GiftsTypeChannel'},
  {flag: 'disallow_premium_gifts', langKey: 'Privacy.GiftsTypePremium'}
];

export type LastSeenSettingsDraft = {
  hideReadTime: boolean
};

export type GiftsSettingsDraft = {
  giftTypes: Record<GiftTypeFlag, boolean>,
  showGiftsButton: boolean
};

export function canHideReadTime(type: PrivacyType, disallowedPeerIds: readonly PeerId[]) {
  return type !== PrivacyType.Everybody || disallowedPeerIds.length > 0;
}

export function createLastSeenSettingsDraft(settings: GlobalPrivacySettings): LastSeenSettingsDraft {
  return {
    hideReadTime: !!settings.pFlags.hide_read_marks
  };
}

export function applyLastSeenSettings(
  settings: GlobalPrivacySettings,
  draft: LastSeenSettingsDraft,
  hideReadTime: boolean
): GlobalPrivacySettings {
  const next = structuredClone(settings);
  next.pFlags ??= {};
  next.pFlags.hide_read_marks = draft.hideReadTime && hideReadTime ? true : undefined;
  return next;
}

export function lastSeenSettingsEqual(
  settings: GlobalPrivacySettings,
  draft: LastSeenSettingsDraft,
  hideReadTime: boolean
) {
  return !!settings.pFlags.hide_read_marks === (draft.hideReadTime && hideReadTime);
}

export function createGiftsSettingsDraft(settings: GlobalPrivacySettings): GiftsSettingsDraft {
  const disallowed = settings.disallowed_gifts?.pFlags;
  return {
    giftTypes: {
      disallow_limited_stargifts: !disallowed?.disallow_limited_stargifts,
      disallow_unlimited_stargifts: !disallowed?.disallow_unlimited_stargifts,
      disallow_unique_stargifts: !disallowed?.disallow_unique_stargifts,
      disallow_stargifts_from_channels: !disallowed?.disallow_stargifts_from_channels,
      disallow_premium_gifts: !disallowed?.disallow_premium_gifts
    },
    showGiftsButton: !!settings.pFlags.display_gifts_button
  };
}

export function applyGiftsSettings(
  settings: GlobalPrivacySettings,
  draft: GiftsSettingsDraft
): GlobalPrivacySettings {
  const next = structuredClone(settings);
  next.pFlags ??= {};
  next.pFlags.display_gifts_button = draft.showGiftsButton ? true : undefined;

  const disallowedPFlags: DisallowedGiftsSettings['pFlags'] = {};
  let hasAnyDisallow = false;
  GIFT_TYPE_TOGGLES.forEach(({flag}) => {
    if(!draft.giftTypes[flag]) {
      disallowedPFlags[flag] = true;
      hasAnyDisallow = true;
    }
  });

  next.disallowed_gifts = hasAnyDisallow ? {
    _: 'disallowedGiftsSettings',
    pFlags: disallowedPFlags
  } : undefined;

  return next;
}

export function giftsSettingsEqual(settings: GlobalPrivacySettings, draft: GiftsSettingsDraft) {
  const current = settings.disallowed_gifts?.pFlags;
  return GIFT_TYPE_TOGGLES.every(({flag}) =>
    !!current?.[flag] === !draft.giftTypes[flag]
  ) && !!settings.pFlags.display_gifts_button === draft.showGiftsButton;
}
