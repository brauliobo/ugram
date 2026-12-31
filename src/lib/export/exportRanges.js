import backend from '@backend';

const DEFAULT_MIN_ID = 1;
const DEFAULT_MAX_ID = 2147483647;

export function normalizeSplitRanges(ranges) {
    if (!Array.isArray(ranges)) return [backend.model.message.createRange(DEFAULT_MIN_ID, DEFAULT_MAX_ID)];
    const normalized = ranges
        .filter((range) => Number.isInteger(range?.min_id) && Number.isInteger(range?.max_id) && range.min_id <= range.max_id)
        .map((range) => backend.model.message.createRange(range.min_id, range.max_id));
    return normalized.length ? normalized : [backend.model.message.createRange(DEFAULT_MIN_ID, DEFAULT_MAX_ID)];
}
