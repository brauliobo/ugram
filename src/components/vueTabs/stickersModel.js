import backend from '@backend';

export function filterStickerSets(coveredSets, query) {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery)
        return coveredSets.map(({ set }) => set);
    return coveredSets
        .map(({ set }) => set)
        .filter((set) => set.title.toLowerCase().includes(normalizedQuery));
}
export function getStickerSetButtonState(set) {
    const installed = !!backend.model.media.stickerSetDetails(set)?.installedDate;
    return {
        installed,
        label: installed ? 'Stickers.SearchAdded' : 'Stickers.SearchAdd'
    };
}
