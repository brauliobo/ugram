export const STICKER_SUGGESTION_LABELS = {
    all: 'SuggestStickersAll',
    installed: 'SuggestStickersInstalled',
    none: 'SuggestStickersNone'
};
export function updateStickersAndEmojiSettings(settings, path, value) {
    const next = structuredClone(settings);
    if (path[0] === 'stickers') {
        if (path[1] === 'suggest') {
            next.stickers.suggest = value;
        }
        else if (path[1] === 'loop') {
            next.stickers.loop = value;
        }
        else {
            next.stickers.dynamicPackOrder = value;
        }
    }
    else if (path[1] === 'suggest') {
        next.emoji.suggest = value;
    }
    else {
        next.emoji.big = value;
    }
    return next;
}
export function upsertStickerSet(sets, stickerSet, prepend = false) {
    const withoutSet = sets.filter((set) => String(set.id) !== String(stickerSet.id));
    return prepend ? [stickerSet, ...withoutSet] : [...withoutSet, stickerSet];
}
export function removeStickerSet(sets, stickerSetId) {
    return sets.filter((set) => String(set.id) !== String(stickerSetId));
}
export function applyStickerSetOrder(sets, order) {
    const byId = new Map(sets.map((set) => [String(set.id), set]));
    const ordered = order.map((id) => byId.get(String(id))).filter((set) => !!set);
    const orderedIds = new Set(ordered.map((set) => String(set.id)));
    const remaining = sets.filter((set) => !orderedIds.has(String(set.id)));
    return [...ordered, ...remaining];
}
export function moveStickerSetToTop(sets, stickerSetId) {
    const stickerSet = sets.find((set) => String(set.id) === String(stickerSetId));
    if (!stickerSet)
        return sets.slice();
    return upsertStickerSet(removeStickerSet(sets, stickerSetId), stickerSet, true);
}
