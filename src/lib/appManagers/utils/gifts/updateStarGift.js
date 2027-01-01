export function updateStarGift(gift, update) {
    var _a;
    const { unsaved, converted, resalePrice, wearing, addCollectionId, removeCollectionId } = update;
    if (unsaved !== undefined) {
        gift.saved.pFlags.unsaved = unsaved ? true : undefined;
    }
    if (converted !== undefined) {
        gift.isConverted = converted;
    }
    if (resalePrice !== undefined) {
        gift.resellPriceStars = resalePrice.find((price) => price._ === 'starsAmount')?.amount;
        gift.resellPriceTon = resalePrice.find((price) => price._ === 'starsTonAmount')?.amount;
        gift.resellOnlyTon = gift.resellPriceTon !== undefined;
        gift.raw = {
            ...gift.raw,
            pFlags: {...gift.raw.pFlags, resale_ton_only: gift.resellOnlyTon || undefined},
            resell_amount: resalePrice.length ? resalePrice : undefined
        };
    }
    if (wearing !== undefined) {
        gift.isWearing = wearing;
    }
    if (addCollectionId !== undefined) {
        const ids = (_a = gift.saved.collection_id) !== null && _a !== void 0 ? _a : [];
        if (!ids.includes(addCollectionId)) {
            gift.saved.collection_id = [...ids, addCollectionId];
        }
    }
    if (removeCollectionId !== undefined) {
        const ids = gift.saved.collection_id;
        if (ids) {
            gift.saved.collection_id = ids.filter((id) => id !== removeCollectionId);
            if (!gift.saved.collection_id.length) {
                gift.saved.collection_id = undefined;
            }
        }
    }
}
