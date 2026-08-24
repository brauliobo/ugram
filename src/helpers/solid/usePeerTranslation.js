import {createSignal, onCleanup} from 'solid-js';
import getPeerTranslation from '@hooks/usePeerTranslation';

export default function usePeerTranslation(peerId) {
  const controller = getPeerTranslation(peerId);
  const [revision, setRevision] = createSignal(0);
  const unsubscribe = controller.subscribe(() => setRevision((value) => value + 1));
  const reactive = (read) => (...args) => {
    revision();
    return read(...args);
  };
  onCleanup(unsubscribe);
  return {
    ...controller,
    areTranslationsAvailable: reactive(controller.areTranslationsAvailable),
    canTranslate: reactive(controller.canTranslate),
    enabled: reactive(controller.enabled),
    language: reactive(controller.language),
    peerLanguage: reactive(controller.peerLanguage),
    shouldShow: reactive(controller.shouldShow)
  };
}
