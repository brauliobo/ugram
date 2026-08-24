import {createRoot} from 'solid-js';
import {describe, expect, it} from 'vitest';
import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import useObservableSnapshot from '@helpers/solid/useObservableSnapshot';

describe('Solid observable snapshot adapter', () => {
  it('tracks neutral snapshots and unsubscribes with its owner', () => {
    const source = createObservableSnapshot('initial');
    const accessor = createSnapshotAccessor(source);
    let snapshot;
    let dispose;

    createRoot((disposeRoot) => {
      dispose = disposeRoot;
      snapshot = useObservableSnapshot(accessor);
    });

    expect(snapshot()).toBe('initial');
    source.setSnapshot('updated');
    expect(snapshot()).toBe('updated');

    dispose();
    source.setSnapshot('after-dispose');
    expect(snapshot()).toBe('updated');
  });
});
