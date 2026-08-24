import { scaffoldVueTab } from '@components/vueTabs/scaffoldVueTab';
export const AppGroupPermissionsVueTab = scaffoldVueTab({
    title: 'ChannelPermissions',
    getComponentModule: () => import('../vueTabs/GroupPermissionsTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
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
    onOpenAfterTimeout: function () {
        this.scrollable.onScroll();
    }
});
export function openGroupPermissionsTab(slider, chatId) {
    return slider.createTab(AppGroupPermissionsVueTab).open({ chatId });
}
