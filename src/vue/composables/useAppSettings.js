import {onBeforeUnmount, shallowRef} from 'vue';
import {createAdapterLifecycle, createAppSettingsAdapter} from '@/vue/adapters';

export default function useAppSettings(providedAdapter) {
  const adapter = providedAdapter || createAppSettingsAdapter();
  const lifecycle = createAdapterLifecycle();
  const settings = shallowRef(adapter.getSnapshot());

  const refresh = () => {
    settings.value = adapter.getSnapshot();
    return settings.value;
  };
  const set = (...args) => {
    const persistence = adapter.set(...args);
    refresh();
    return persistence;
  };
  const setPath = (path, value) => {
    const persistence = adapter.setPath(path, value);
    refresh();
    return persistence;
  };

  adapter.subscribe(({settings: nextSettings}) => {
    settings.value = nextSettings;
  }, lifecycle);
  onBeforeUnmount(() => lifecycle.dispose());

  return {
    adapter,
    refresh,
    set,
    setPath,
    settings
  };
}
