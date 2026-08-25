import rootScope from '@lib/rootScope';
import {scaffoldVueTab} from '@components/vueTabs/scaffoldVueTab';

export const AppGroupStickersTab = scaffoldVueTab({
  title: ({isEmoji}) => isEmoji ? 'GroupEmojiPack' : 'GroupStickers',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/GroupStickersTab.vue'),
  getComponentProps: function(payload) {
    const tab = {
      header: this.header,
      close: () => this.close(),
      setConfirmationGuard: (guard) => {
        this.isConfirmationNeededOnClose = guard;
      },
      container: this.container,
      title: this.title,
      middleware: this.middlewareHelper.get(),
      slider: this.slider,
      managers: this.managers
    };
    const managers = {
      appChatsManager: this.managers.appChatsManager,
      appProfileManager: this.managers.appProfileManager,
      appStickersManager: this.managers.appStickersManager,
      getAppConfig: () => this.managers.apiManager.getAppConfig()
    };
    return {tab, payload, managers, eventSource: rootScope};
  }
});

export function openGroupStickersTab(sidebar, chatId, isEmoji) {
  const current = sidebar.getHistory().slice(-1)[0];
  if(current instanceof AppGroupStickersTab &&
    current.payload?.chatId === chatId &&
    !!current.payload?.isEmoji === isEmoji) {
    sidebar.toggleSidebar(true);
    return;
  }

  sidebar.createTab(AppGroupStickersTab).open({chatId, isEmoji});
  sidebar.toggleSidebar(true);
}
