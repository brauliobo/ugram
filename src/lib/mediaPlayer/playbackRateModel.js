import {getAdjacentPlaybackSpeed, normalizePlaybackSpeed} from '@components/playbackSpeedPolicy';

export function createPlaybackRateModel(controller) {
  let value = controller.playbackRate || 1;
  const listeners = new Set();
  const notify = () => listeners.forEach((listener) => listener(value));
  const onPlaybackParams = () => {
    value = controller.playbackRate || 1;
    notify();
  };
  controller.addEventListener('playbackParams', onPlaybackParams);
  return {
    getValue: () => value,
    subscribe(listener) {
      listeners.add(listener);
      listener(value);
      return () => listeners.delete(listener);
    },
    set(valueOrUpdater) {
      const next = typeof valueOrUpdater === 'function' ? valueOrUpdater(value) : valueOrUpdater;
      controller.playbackRate = normalizePlaybackSpeed(next);
    },
    change(amount) {
      controller.playbackRate = getAdjacentPlaybackSpeed(value, amount);
    },
    dispose() {
      controller.removeEventListener('playbackParams', onPlaybackParams);
      listeners.clear();
    }
  };
}
