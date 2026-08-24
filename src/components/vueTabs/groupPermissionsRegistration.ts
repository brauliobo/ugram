import type SidebarSlider from '@components/slider';
import {scaffoldVueTab} from '@components/vueTabs/scaffoldVueTab';
import GroupPermissionsTab from '@components/vueTabs/GroupPermissionsTab.vue';
import type {GroupPermissionsPayload, GroupPermissionsTabBridge} from '@components/vueTabs/groupPermissionsModel';

export const AppGroupPermissionsVueTab = scaffoldVueTab<GroupPermissionsPayload>({
  title: 'ChannelPermissions',
  getComponentModule: () => Promise.resolve({default: GroupPermissionsTab}),
  getComponentProps: function(payload) {
    return {
      tab: {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard: Parameters<GroupPermissionsTabBridge['setConfirmationGuard']>[0]) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        },
        container: this.container,
        content: this.content,
        scrollable: this.scrollable,
        middleware: this.middlewareHelper.get(),
        listenerSetter: this.listenerSetter,
        slider: this.slider,
        managers: this.managers
      },
      payload,
      managers: {
        appChatsManager: this.managers.appChatsManager,
        appProfileManager: this.managers.appProfileManager,
        getAppConfig: () => this.managers.apiManager.getConfig()
      }
    };
  },
  onOpenAfterTimeout: function() {
    this.scrollable.onScroll();
  }
});

export function openGroupPermissionsTab(slider: SidebarSlider, chatId: ChatId) {
  return slider.createTab(AppGroupPermissionsVueTab).open({chatId});
}
