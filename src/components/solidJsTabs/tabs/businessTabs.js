import {scaffoldVueTab} from '@components/vueTabs/scaffoldVueTab';
import {tabRegistry} from '@components/solidJsTabs/tabRegistry';
import {createTabBridge} from '@components/solidJsTabs/tabs/tabBridge';
import {AppChatAutomationTab} from '@components/solidJsTabs/tabs/settingsLeafTabs';
import backend from '@backend';

function createBusinessManagers(tab) {
  return {
    appBusinessManager: backend.business,
    appProfileManager: backend.profile
  };
}

export const AppBusinessHoursTab = scaffoldVueTab({
  title: 'BusinessHoursProfile',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/business/BusinessHoursTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {container: this.container}),
      payload,
      managers: createBusinessManagers(this)
    };
  }
});
AppBusinessHoursTab.noSame = true;
tabRegistry.AppBusinessHoursTab = AppBusinessHoursTab;

export const AppBusinessLocationTab = scaffoldVueTab({
  title: 'BusinessProfileLocation',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/business/BusinessLocationTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {container: this.container}),
      payload,
      managers: createBusinessManagers(this)
    };
  }
});
AppBusinessLocationTab.noSame = true;
tabRegistry.AppBusinessLocationTab = AppBusinessLocationTab;

export const AppQuickRepliesTab = scaffoldVueTab({
  title: 'Quick Replies',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/business/QuickRepliesTab.vue'),
  getComponentProps: function() {
    return {
      tab: createTabBridge(this, {container: this.container}),
      managers: createBusinessManagers(this)
    };
  }
});
AppQuickRepliesTab.noSame = true;
tabRegistry.AppQuickRepliesTab = AppQuickRepliesTab;

export const AppBusinessMessagesTab = scaffoldVueTab({
  title: 'Greeting & Away Messages',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/business/BusinessMessagesTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {container: this.container}),
      payload,
      managers: createBusinessManagers(this)
    };
  }
});
AppBusinessMessagesTab.noSame = true;
tabRegistry.AppBusinessMessagesTab = AppBusinessMessagesTab;

export const AppBusinessChatLinksTab = scaffoldVueTab({
  title: 'Chat Links',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/business/BusinessChatLinksTab.vue'),
  getComponentProps: function() {
    return {
      tab: createTabBridge(this, {container: this.container}),
      managers: createBusinessManagers(this)
    };
  }
});
AppBusinessChatLinksTab.noSame = true;
tabRegistry.AppBusinessChatLinksTab = AppBusinessChatLinksTab;

export const AppTelegramBusinessTab = scaffoldVueTab({
  title: 'Telegram Business',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/TelegramBusinessTab.vue'),
  getComponentProps: function() {
    return {
      tab: createTabBridge(this, {container: this.container}),
      managers: createBusinessManagers(this),
      navigation: {
        openHours: (payload) => void this.slider.createTab(AppBusinessHoursTab).open(payload),
        openLocation: (payload) => void this.slider.createTab(AppBusinessLocationTab).open(payload),
        openQuickReplies: () => void this.slider.createTab(AppQuickRepliesTab).open(),
        openMessages: (payload) => void this.slider.createTab(AppBusinessMessagesTab).open(payload),
        openChatLinks: () => void this.slider.createTab(AppBusinessChatLinksTab).open(),
        openChatbots: (connectedBot) => {
          const chatbotsTab = tabRegistry.AppChatAutomationTab || AppChatAutomationTab;
          void this.slider.createTab(chatbotsTab).open({connectedBot});
        }
      }
    };
  }
});
AppTelegramBusinessTab.noSame = true;
tabRegistry.AppTelegramBusinessTab = AppTelegramBusinessTab;
