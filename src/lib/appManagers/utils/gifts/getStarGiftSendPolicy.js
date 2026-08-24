export default function getStarGiftSendPolicy(gift, disallowedGifts) {
    const uniqueAllowed = !(disallowedGifts === null || disallowedGifts === void 0 ? void 0 : disallowedGifts.disallow_unique_stargifts);
    if (gift.isResale || gift.raw._ === 'starGiftUnique') {
        return {
            allowed: uniqueAllowed,
            forceUpgrade: false,
            upgradeAllowed: false
        };
    }
    const limited = !!gift.raw.pFlags.limited;
    const baseAllowed = limited ?
        !(disallowedGifts === null || disallowedGifts === void 0 ? void 0 : disallowedGifts.disallow_limited_stargifts) :
        !(disallowedGifts === null || disallowedGifts === void 0 ? void 0 : disallowedGifts.disallow_unlimited_stargifts);
    const upgradeAllowed = limited && gift.raw.upgrade_stars !== undefined && uniqueAllowed;
    return {
        allowed: baseAllowed || upgradeAllowed,
        forceUpgrade: !baseAllowed && upgradeAllowed,
        upgradeAllowed
    };
}
