import {describe, expect, it, vi} from 'vitest';
import cacheThenRevalidate from './cacheThenRevalidate';

describe('cacheThenRevalidate', () => {
  it('returns cache immediately and revalidates when stale', async() => {
    const apply = vi.fn();
    const fetch = vi.fn(() => Promise.resolve('fresh'));
    expect(cacheThenRevalidate({apply, cached: 'stale', fetch, fresh: true})).toBe('stale');
    await Promise.resolve();
    expect(apply).toHaveBeenCalledWith('fresh');
    expect(cacheThenRevalidate({apply, cached: 'stale', fetch, fresh: false})).toBe('stale');
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('fetches when cache is missing', () => {
    const fetch = vi.fn(() => 'network');
    expect(cacheThenRevalidate({cached: undefined, fetch, fresh: true})).toBe('network');
  });
});
