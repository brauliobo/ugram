import {createSignal, onCleanup} from 'solid-js';
import I18n from '@lib/langPack';

export default function useLanguageSnapshot(source = I18n) {
  const [snapshot, setSnapshot] = createSignal(source.getSnapshot());
  const unsubscribe = source.subscribe((update) => setSnapshot(update.snapshot));

  onCleanup(unsubscribe);
  return snapshot;
}
