import {VueRegionMode} from '@/vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import {getAppSidebarLeft} from '@components/sidebarLeft/getAppSidebarLeft';
import {
  AppDataAndStorageTab,
  AppDownloadsTab,
  AppKeyboardShortcutsTab,
  AppSettingsTab
} from '@components/solidJsTabs/tabs';
import {appImManager} from '@lib/appImManagerInstance';
import rootScope from '@lib/rootScope';
import {foldersSource} from '@stores/folders';
import QuickSwitcherPopup from './QuickSwitcherPopup.vue';

let activePopup = null;

function runDefaultAction(actionId) {
  const sidebar = getAppSidebarLeft();
  if(actionId === 'settings') {
    sidebar?.createTab(AppSettingsTab).open();
    return;
  }
  if(actionId === 'downloads') {
    sidebar?.createTab(AppDownloadsTab).open();
    return;
  }
  if(actionId === 'keyboard_shortcuts') {
    sidebar?.createTab(AppKeyboardShortcutsTab).open();
    return;
  }
  if(actionId === 'new_group') {
    void import('@components/sidebarLeft/tabs/createNewGroupTab').then(({default: openNewGroupTab}) => {
      if(sidebar) {
        openNewGroupTab(sidebar);
      }
    });
    return;
  }
  if(actionId === 'export_data') {
    sidebar?.createTab(AppDataAndStorageTab).open();
  }
}

export function openQuickSwitcherPopup(options = {}) {
  if(activePopup && !activePopup.destroyed) {
    activePopup.hide();
    activePopup = null;
    return null;
  }

  const popup = createVuePopup({
    className: 'quick-switcher-popup-shell',
    closable: true,
    layoutComponent: QuickSwitcherPopup,
    layoutProps: {
      managers: options.managers || rootScope.managers,
      foldersSource: options.foldersSource || foldersSource,
      myId: options.myId !== undefined ? options.myId : rootScope.myId,
      dialogs: options.dialogs,
      actions: options.actions,
      onSelectPeer: options.onSelectPeer || ((peerId) => {
        void appImManager.setInnerPeer({peerId});
      }),
      onSelectFolder: options.onSelectFolder || ((_folderId, folderIndex) => {
        const {onClick} = foldersSource.getSnapshot();
        if(typeof folderIndex === 'number' && folderIndex >= 0) {
          onClick?.(folderIndex);
        }
      }),
      onRunAction: options.onRunAction || runDefaultAction
    },
    mode: VueRegionMode.PURE_VAPOR,
    overlayClosable: true,
    showAvatar: false,
    testId: options.testId || 'quick-switcher-popup'
  });

  activePopup = popup;
  popup.addEventListener('closeAfterTimeout', () => {
    if(activePopup === popup) {
      activePopup = null;
    }
    options.onCloseAfterTimeout?.();
  });
  popup.show();
  return popup;
}

export default openQuickSwitcherPopup;
