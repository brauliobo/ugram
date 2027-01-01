import { describe, expect, it } from 'vitest';
import { canLoadGifsPage, createGifsSearchState, finishGifsPage, resetGifsSearchState } from '@components/vueTabs/gifsModel';
describe('gifs search model', () => {
    it('resets paging state for a new query', () => {
        const state = createGifsSearchState();
        state.inFlight = true;
        state.nextCursor = 'page-2';
        state.loadedAll = true;
        resetGifsSearchState(state);
        expect(state).toEqual({ inFlight: false, nextCursor: undefined, loadedAll: false });
        expect(canLoadGifsPage(state)).toBe(true);
    });
    it('ignores a stale page after the input query changes', () => {
        const state = createGifsSearchState();
        state.inFlight = true;
        expect(finishGifsPage(state, 'cats', 'dogs', 'page-2', 3)).toBe(false);
        expect(state).toEqual({ inFlight: false, nextCursor: undefined, loadedAll: false });
    });
    it('marks an empty page as complete and keeps a next page loadable otherwise', () => {
        const state = createGifsSearchState();
        state.inFlight = true;
        expect(finishGifsPage(state, 'cats', 'cats', 'page-2', 2)).toBe(true);
        expect(state).toEqual({ inFlight: false, nextCursor: 'page-2', loadedAll: false });
        state.inFlight = true;
        expect(finishGifsPage(state, 'cats', 'cats', undefined, 0)).toBe(true);
        expect(state.loadedAll).toBe(true);
        expect(canLoadGifsPage(state)).toBe(false);
    });
});
