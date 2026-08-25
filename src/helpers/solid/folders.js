import {createRoot} from 'solid-js';
import {createStore, reconcile} from 'solid-js/store';
import {foldersSource} from '@stores/folders';

const solidFoldersStore = createRoot(() => {
  const [state, setState] = createStore(foldersSource.getSnapshot());
  foldersSource.subscribe((snapshot) => setState(reconcile(snapshot)));
  return {
    applyFolderOrder: foldersSource.applyFolderOrder,
    get folderItems() {
      return state.folderItems;
    },
    hydrateFilters: foldersSource.hydrateFilters,
    onClick: () => state.onClick,
    requestFolderOrder: foldersSource.requestFolderOrder,
    selectedFolderId: () => state.selectedFolderId,
    selectedFolderIndex: () => state.selectedFolderIndex,
    setOnClick: foldersSource.setOnClick,
    setSelectedFolderId: foldersSource.setSelectedFolderId
  };
});

export default function useFolders() {
  return solidFoldersStore;
}
