export type GifsSearchState = {
  inFlight: boolean,
  nextOffset: string,
  loadedAll: boolean
};

export function createGifsSearchState(): GifsSearchState {
  return {
    inFlight: false,
    nextOffset: '',
    loadedAll: false
  };
}

export function resetGifsSearchState(state: GifsSearchState) {
  state.inFlight = false;
  state.nextOffset = '';
  state.loadedAll = false;
}

export function canLoadGifsPage(state: GifsSearchState) {
  return !state.inFlight && !state.loadedAll;
}

export function finishGifsPage(
  state: GifsSearchState,
  resultQuery: string,
  currentQuery: string,
  nextOffset: string,
  resultCount: number
) {
  state.inFlight = false;
  if(resultQuery !== currentQuery) return false;

  state.nextOffset = nextOffset || '';
  state.loadedAll = resultCount === 0;
  return true;
}
