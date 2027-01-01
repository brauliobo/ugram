import {computed} from 'vue';
import {createAppStateAdapter} from '@/vue/adapters/appState';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import useObservableSnapshot from '@/vue/composables/useObservableSnapshot';
import {freezeSource} from '@stores/sessionConfig';
import {onBeforeUnmount, shallowRef} from 'vue';

export default function useAppState(providedAdapter) {
  const adapter = providedAdapter || createAppStateAdapter();
  const lifecycle = createAdapterLifecycle();
  const snapshot = shallowRef(adapter.getSnapshot());
  const freeze = useObservableSnapshot(freezeSource);

  adapter.subscribe((next) => snapshot.value = next, lifecycle);
  onBeforeUnmount(() => lifecycle.dispose());

  return {
    isFrozen: computed(() => !!freeze.value),
    set: adapter.set,
    snapshot
  };
}
