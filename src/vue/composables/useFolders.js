import {computed, onBeforeUnmount, shallowRef} from 'vue';
import {getFolderTitle} from '@components/sidebarLeft/foldersSidebarContent/utils';
import {createFoldersAdapter} from '@/vue/adapters/folders';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';

const formattedFolderCache = new WeakMap();

function formatFolderItem(folder) {
  if(!folder?.filter) {
    return folder;
  }
  let formatted = formattedFolderCache.get(folder);
  if(!formatted) {
    formatted = {
      ...folder,
      ...getFolderTitle(folder.filter)
    };
    formattedFolderCache.set(folder, formatted);
  }
  return formatted;
}

export default function useFolders(providedAdapter) {
  const adapter = providedAdapter || createFoldersAdapter();
  const lifecycle = createAdapterLifecycle();
  const snapshot = shallowRef(adapter.getSnapshot());

  adapter.subscribe((next) => snapshot.value = next, lifecycle);
  onBeforeUnmount(() => lifecycle.dispose());

  const rawFolderItems = computed(() => snapshot.value.folderItems);
  const folderItems = computed(() => rawFolderItems.value.map(formatFolderItem));

  return {
    folderItems,
    isPremium: computed(() => snapshot.value.isPremium),
    selectedFolderId: computed(() => snapshot.value.selectedFolderId),
    snapshot
  };
}
