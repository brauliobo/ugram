export function createGifsSearchState() {
    return {
        inFlight: false,
        nextOffset: '',
        loadedAll: false
    };
}
export function resetGifsSearchState(state) {
    state.inFlight = false;
    state.nextOffset = '';
    state.loadedAll = false;
}
export function canLoadGifsPage(state) {
    return !state.inFlight && !state.loadedAll;
}
export function finishGifsPage(state, resultQuery, currentQuery, nextOffset, resultCount) {
    state.inFlight = false;
    if (resultQuery !== currentQuery)
        return false;
    state.nextOffset = nextOffset || '';
    state.loadedAll = resultCount === 0;
    return true;
}
