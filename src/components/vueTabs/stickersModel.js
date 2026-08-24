export function filterStickerSets(coveredSets, query) {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery)
        return coveredSets.map(({ set }) => set);
    return coveredSets
        .map(({ set }) => set)
        .filter((set) => set.title.toLowerCase().includes(normalizedQuery));
}
export function getStickerSetButtonState(set) {
    return {
        installed: !!set.installed_date,
        label: set.installed_date ? 'Stickers.SearchAdded' : 'Stickers.SearchAdd'
    };
}
