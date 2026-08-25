import {getAdjacentPlaybackSpeed, normalizePlaybackSpeed} from '@components/playbackSpeedPolicy';

export function createPlaybackRateModel(controller) {
  let value = controller.playbackRate || 1;
  let disposed = false;
  const listeners = new Set();
  const notify = () => {
    if(disposed) return;
    listeners.forEach((listener) => listener(value));
  };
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
      if(disposed) return;
      const next = typeof valueOrUpdater === 'function' ? valueOrUpdater(value) : valueOrUpdater;
      controller.playbackRate = normalizePlaybackSpeed(next);
    },
    change(amount) {
      if(disposed) return;
      controller.playbackRate = getAdjacentPlaybackSpeed(value, amount);
    },
    dispose() {
      if(disposed) return;
      disposed = true;
      controller.removeEventListener('playbackParams', onPlaybackParams);
      listeners.clear();
    }
  };
}
