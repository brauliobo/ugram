export function filterStickerSets(coveredSets, query) {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery)
        return coveredSets.map(({ set }) => set);
    return coveredSets
        .map(({ set }) => set)
        .filter((set) => set.title.toLowerCase().includes(normalizedQuery));
}
