import {computed, onBeforeUnmount, shallowRef} from 'vue';
import {createAppStateAdapter} from '@/vue/adapters/appState';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';

export default function useAppState(providedAdapter) {
  const adapter = providedAdapter || createAppStateAdapter();
  const lifecycle = createAdapterLifecycle();
  const snapshot = shallowRef(adapter.getSnapshot());

  adapter.subscribe((next) => snapshot.value = next, lifecycle);
  onBeforeUnmount(() => lifecycle.dispose());

  return {
    appConfig: computed(() => snapshot.value.appConfig),
    isFrozen: computed(() => !!snapshot.value.appConfig?.freeze_since_date),
    set: adapter.set,
    snapshot
  };
}
