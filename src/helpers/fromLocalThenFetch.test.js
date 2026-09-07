import {describe, expect, it, vi} from 'vitest';
import fromLocalThenFetch, {readSwrThenFetch} from './fromLocalThenFetch';

describe('fromLocalThenFetch', () => {
  it('returns the snapshot and revalidates in the background', async() => {
    const fetch = vi.fn(() => Promise.resolve('fresh'));
    const painted = fromLocalThenFetch('stale', fetch);
    expect(painted.cached).toBe(true);
    expect(await painted.result).toBe('stale');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('treats null as a loaded miss and fetches only when undefined', async() => {
    expect((await fromLocalThenFetch(null, () => 'fresh').result)).toBe(null);
    const painted = fromLocalThenFetch(undefined, () => 'fresh');
    expect(painted.cached).toBe(false);
    expect(await painted.result).toBe('fresh');
  });

  it('reads an SWR store without blocking on a warm entry', async() => {
    const store = {
      getCached: () => ({id: 1}),
      request: vi.fn(() => Promise.resolve({id: 2}))
    };
    const painted = readSwrThenFetch(store, 1);
    expect(painted.cached).toBe(true);
    expect(await painted.result).toEqual({id: 1});
    expect(store.request).toHaveBeenCalledWith(1);
  });
});
