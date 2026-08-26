export const DEFAULT_SPLIT_RANGE = Object.freeze({
    _: 'messageRange',
    max_id: 2147483647,
    min_id: 1
});

export function normalizeSplitRanges(ranges) {
    if (!Array.isArray(ranges)) return [{...DEFAULT_SPLIT_RANGE}];
    const normalized = ranges
        .filter((range) => Number.isInteger(range?.min_id) && Number.isInteger(range?.max_id) && range.min_id <= range.max_id)
        .map((range) => ({
            _: range._ || 'messageRange',
            max_id: range.max_id,
            min_id: range.min_id
        }));
    return normalized.length ? normalized : [{...DEFAULT_SPLIT_RANGE}];
}
