import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import ImportHistory from '@components/popups/importHistory/ImportHistory.vue';

export function showImportHistory() {
  const popup = createVuePopup({
    bodyComponent: ImportHistory,
    titleLangKey: 'ImportHistory',
    testId: 'history-import-popup',
    closable: true,
    showAvatar: false
  });
  popup.show();
}
