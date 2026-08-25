import {createRoot, getOwner, onCleanup} from 'solid-js';
import {createStore} from 'solid-js/store';
import {getHistoryStorageAccessor} from '@stores/historyStorages';

const mirrors = new WeakMap();

function createMirror(accessor) {
  const initial = Object.defineProperties({}, Object.getOwnPropertyDescriptors(accessor.getSnapshot()));
  const [historyStorage, setHistoryStorage] = createRoot(() => createStore(initial));
  return {accessor, historyStorage, setHistoryStorage, subscribers: 0, unsubscribe: undefined};
}

function applyChange(mirror, value, change) {
  if(!change) {
    mirror.setHistoryStorage({...value});
    return;
  }
  if(change.path.length) mirror.setHistoryStorage(...change.path, change.value);
  else mirror.setHistoryStorage(change.value);
}

export default function useHistoryStorage(key) {
  if(!key) return;
  const accessor = getHistoryStorageAccessor(key);
  let mirror = mirrors.get(accessor);
  if(!mirror) {
    mirror = createMirror(accessor);
    mirrors.set(accessor, mirror);
  }

  if(getOwner()) {
    if(mirror.subscribers++ === 0) {
      mirror.unsubscribe = accessor.subscribe((value, change) => applyChange(mirror, value, change));
    }
    onCleanup(() => {
      if(--mirror.subscribers !== 0) return;
      mirror.unsubscribe();
      mirror.unsubscribe = undefined;
    });
  }

  return mirror.historyStorage;
}
