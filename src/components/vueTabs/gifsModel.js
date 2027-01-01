export function createGifsSearchState() {
    return {
        inFlight: false,
        nextCursor: undefined,
        loadedAll: false
    };
}
export function resetGifsSearchState(state) {
    state.inFlight = false;
    state.nextCursor = undefined;
    state.loadedAll = false;
}
export function canLoadGifsPage(state) {
    return !state.inFlight && !state.loadedAll;
}
export function finishGifsPage(state, resultQuery, currentQuery, nextCursor, resultCount) {
    state.inFlight = false;
    if (resultQuery !== currentQuery)
        return false;
    state.nextCursor = nextCursor || undefined;
    state.loadedAll = resultCount === 0 || !state.nextCursor;
    return true;
}
