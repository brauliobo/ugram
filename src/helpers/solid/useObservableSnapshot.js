import {createSignal, onCleanup} from 'solid-js';

export default function useObservableSnapshot(accessor, options) {
  const [snapshot, setSnapshot] = createSignal(accessor.getSnapshot(), options);
  const unsubscribe = accessor.subscribe(setSnapshot);

  onCleanup(unsubscribe);
  return snapshot;
}
