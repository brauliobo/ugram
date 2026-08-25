import {computed, onBeforeUnmount, shallowRef} from 'vue';
import {getFolderTitle} from '@components/sidebarLeft/foldersSidebarContent/utils';
import {createFoldersAdapter} from '@/vue/adapters/folders';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';

export default function useFolders(providedAdapter) {
  const adapter = providedAdapter || createFoldersAdapter();
  const lifecycle = createAdapterLifecycle();
  const snapshot = shallowRef(adapter.getSnapshot());

  adapter.subscribe((next) => snapshot.value = next, lifecycle);
  onBeforeUnmount(() => lifecycle.dispose());

  return {
    folderItems: computed(() => snapshot.value.folderItems.map((folder) => folder.filter ? {
      ...folder,
      ...getFolderTitle(folder.filter)
    } : folder)),
    isPremium: computed(() => snapshot.value.isPremium),
    selectedFolderId: computed(() => snapshot.value.selectedFolderId),
    snapshot
  };
}
