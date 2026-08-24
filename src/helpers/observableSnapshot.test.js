import {describe, expect, it, vi} from 'vitest';
import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';

describe('observable snapshot', () => {
  it('preserves initial and accessor semantics', () => {
    const source = createObservableSnapshot(3);
    const accessor = createSnapshotAccessor(source, (value) => value * 2);

    expect(source.getSnapshot()).toBe(3);
    expect(accessor()).toBe(6);
    expect(accessor.getSnapshot()).toBe(6);
  });

  it('notifies ordered updates, dedupes, and unsubscribes safely', () => {
    const source = createObservableSnapshot('initial');
    const first = vi.fn();
    const second = vi.fn();
    const unsubscribeFirst = source.subscribe(first);
    source.subscribe(second);

    expect(source.setSnapshot('initial')).toBe(false);
    expect(source.setSnapshot('updated')).toBe(true);
    expect(first).toHaveBeenCalledWith('updated');
    expect(second).toHaveBeenCalledWith('updated');
    expect(first.mock.invocationCallOrder[0]).toBeLessThan(second.mock.invocationCallOrder[0]);

    unsubscribeFirst();
    unsubscribeFirst();
    source.setSnapshot((value) => value + '-again');
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenLastCalledWith('updated-again');
  });
});
