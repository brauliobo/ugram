import {computed, onBeforeUnmount, shallowRef} from 'vue';
import {createFoldersSidebarAdapter} from '@/vue/adapters/foldersSidebar';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';

export default function useFoldersSidebar(providedAdapter) {
  const adapter = providedAdapter || createFoldersSidebarAdapter();
  const lifecycle = createAdapterLifecycle();
  const snapshot = shallowRef(adapter.getSnapshot());

  adapter.subscribe((next) => snapshot.value = next, lifecycle);
  onBeforeUnmount(() => lifecycle.dispose());

  return {
    foldersSidebarShown: computed(() => snapshot.value.foldersSidebarShown),
    snapshot
  };
}
