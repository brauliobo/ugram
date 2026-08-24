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
        if (resalePrice.length === 0) {
            gift.resellPriceStars = null;
            gift.resellPriceTon = null;
            gift.resellOnlyTon = false;
            const raw = gift.raw;
            raw.pFlags.resale_ton_only = undefined;
            raw.resell_amount = undefined;
        }
        else {
            gift.resellOnlyTon = false;
            for (const price of resalePrice) {
                if (price._ === 'starsAmount') {
                    gift.resellPriceStars = price.amount;
                }
                else if (price._ === 'starsTonAmount') {
                    gift.resellPriceTon = price.amount;
                    gift.resellOnlyTon = true;
                }
            }
            const raw = gift.raw;
            raw.pFlags.resale_ton_only = gift.resellOnlyTon ? true : undefined;
            raw.resell_amount = resalePrice;
        }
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
