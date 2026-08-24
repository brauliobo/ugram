import {createSignal, onCleanup} from 'solid-js';

export default function useObservableSnapshot(accessor) {
  const [snapshot, setSnapshot] = createSignal(accessor.getSnapshot());
  const unsubscribe = accessor.subscribe(setSnapshot);

  onCleanup(unsubscribe);
  return snapshot;
}
