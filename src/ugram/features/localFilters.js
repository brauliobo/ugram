export const UGRAM_LOCAL_FILTER_ID_START = 10000;
export function isUgramLocalFilterId(id) {
    return id >= UGRAM_LOCAL_FILTER_ID_START;
}
export function isUgramLocalFilter(filter) {
    return isUgramLocalFilterId(filter.id);
}
export function markUgramLocalFilter(filter) {
    return Object.assign({}, filter, { ugramLocal: true });
}
export function getNextUgramLocalFilterId(filters) {
    return Math.max(UGRAM_LOCAL_FILTER_ID_START - 1, ...filters.map((filter) => filter.id)) + 1;
}
