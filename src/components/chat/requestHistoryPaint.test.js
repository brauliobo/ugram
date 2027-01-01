import {describe, expect, it, vi} from 'vitest';
import {paintHistoryResult, paintScheduledHistory} from './requestHistoryPaint';

describe('history paint', () => {
  it('keeps a local slice and revalidates behind the paint', async() => {
    const revalidate = vi.fn(() => Promise.resolve({history: [9]}));
    const painted = paintHistoryResult({history: [3, 2]}, revalidate);
    expect(painted.cached).toBe(true);
    expect(await painted.result).toEqual({history: [3, 2]});
    expect(revalidate).toHaveBeenCalledWith(true);
  });

  it('falls through to the fetch on a cold miss', async() => {
    const painted = paintHistoryResult(undefined, () => ({history: [1]}));
    expect(painted.cached).toBe(false);
    expect(await painted.result).toEqual({history: [1]});
  });

  it('reverses cached scheduled mids for the first paint', async() => {
    const painted = paintScheduledHistory([1, 2, 3], vi.fn());
    expect(painted.cached).toBe(true);
    expect((await painted.result).history).toEqual([3, 2, 1]);
  });
});
