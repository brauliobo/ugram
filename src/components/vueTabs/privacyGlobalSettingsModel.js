import PrivacyType from '@appManagers/utils/privacy/privacyType';
export const GIFT_TYPE_TOGGLES = [
    { flag: 'disallow_limited_stargifts', langKey: 'Privacy.GiftsTypeLimited' },
    { flag: 'disallow_unlimited_stargifts', langKey: 'Privacy.GiftsTypeUnlimited' },
    { flag: 'disallow_unique_stargifts', langKey: 'Privacy.GiftsTypeUnique' },
    { flag: 'disallow_stargifts_from_channels', langKey: 'Privacy.GiftsTypeChannel' },
    { flag: 'disallow_premium_gifts', langKey: 'Privacy.GiftsTypePremium' }
];
export function canHideReadTime(type, disallowedPeerIds) {
    return type !== PrivacyType.Everybody || disallowedPeerIds.length > 0;
}
export function createLastSeenSettingsDraft(settings) {
    return {
        hideReadTime: !!settings.pFlags.hide_read_marks
    };
}
export function applyLastSeenSettings(settings, draft, hideReadTime) {
    var _a;
    const next = structuredClone(settings);
    (_a = next.pFlags) !== null && _a !== void 0 ? _a : (next.pFlags = {});
    next.pFlags.hide_read_marks = draft.hideReadTime && hideReadTime ? true : undefined;
    return next;
}
export function lastSeenSettingsEqual(settings, draft, hideReadTime) {
    return !!settings.pFlags.hide_read_marks === (draft.hideReadTime && hideReadTime);
}
export function createGiftsSettingsDraft(settings) {
    var _a;
    const disallowed = (_a = settings.disallowed_gifts) === null || _a === void 0 ? void 0 : _a.pFlags;
    return {
        giftTypes: {
            disallow_limited_stargifts: !(disallowed === null || disallowed === void 0 ? void 0 : disallowed.disallow_limited_stargifts),
            disallow_unlimited_stargifts: !(disallowed === null || disallowed === void 0 ? void 0 : disallowed.disallow_unlimited_stargifts),
            disallow_unique_stargifts: !(disallowed === null || disallowed === void 0 ? void 0 : disallowed.disallow_unique_stargifts),
            disallow_stargifts_from_channels: !(disallowed === null || disallowed === void 0 ? void 0 : disallowed.disallow_stargifts_from_channels),
            disallow_premium_gifts: !(disallowed === null || disallowed === void 0 ? void 0 : disallowed.disallow_premium_gifts)
        },
        showGiftsButton: !!settings.pFlags.display_gifts_button
    };
}
export function applyGiftsSettings(settings, draft) {
    var _a;
    const next = structuredClone(settings);
    (_a = next.pFlags) !== null && _a !== void 0 ? _a : (next.pFlags = {});
    next.pFlags.display_gifts_button = draft.showGiftsButton ? true : undefined;
    const disallowedPFlags = {};
    let hasAnyDisallow = false;
    GIFT_TYPE_TOGGLES.forEach(({ flag }) => {
        if (!draft.giftTypes[flag]) {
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
export function giftsSettingsEqual(settings, draft) {
    var _a;
    const current = (_a = settings.disallowed_gifts) === null || _a === void 0 ? void 0 : _a.pFlags;
    return GIFT_TYPE_TOGGLES.every(({ flag }) => !!(current === null || current === void 0 ? void 0 : current[flag]) === !draft.giftTypes[flag]) && !!settings.pFlags.display_gifts_button === draft.showGiftsButton;
}
