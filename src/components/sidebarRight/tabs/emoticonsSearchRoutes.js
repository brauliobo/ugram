import rootScope from '@lib/rootScope';
import {scaffoldVueTab} from '@components/vueTabs/scaffoldVueTab';

export const EMOTICONS_SEARCH_ROUTE = {
  gifs:     'gifs',
  stickers: 'stickers'
};

export function createSearchFocusController() {
  let focus;

  return {
    clear(callback) {
      if(focus === callback)
        focus = undefined;
    },
    focus() {
      focus?.();
    },
    set(callback) {
      focus = callback;
    }
  };
}

function getNavigation(tab) {
  return {
    ensureSidebarOpen: () => tab.slider.toggleSidebar(true),
    sendDocument: (document, target) => import('@lib/appImManager').then(({default: appImManager}) => appImManager.chat.input.sendMessageWithDocument({document, target})),
    closeSidebar: () => tab.slider.onCloseBtnClick(),
    closeAfterSend: () => import('@helpers/mediaSizes').then(({default: mediaSizes}) => mediaSizes.isMobile)
  };
}

function getTabProps(tab) {
  tab.searchFocusController ||= createSearchFocusController();

  return {
    tab: {
      container:      tab.container,
      listenerSetter: tab.listenerSetter,
      scrollable:     tab.scrollable,
      title:          tab.title
    },
    focusController: tab.searchFocusController,
    navigation:      getNavigation(tab)
  };
}

function addFocusContract(Tab) {
  Tab.prototype.focusSearch = function() {
    this.searchFocusController?.focus();
  };
  return Tab;
}

export const AppGifsSearchTab = addFocusContract(scaffoldVueTab({
  title: 'SearchGifsTitle',
  getComponentModule: () => import('@components/vueTabs/GifsTab.vue'),
  getComponentProps: function() {
    return {
      ...getTabProps(this),
      managers: {
        appInlineBotsManager: this.managers.appInlineBotsManager,
        appUsersManager:      this.managers.appUsersManager
      }
    };
  }
}));

export const AppStickersSearchTab = addFocusContract(scaffoldVueTab({
  title: 'StickersName',
  getComponentModule: () => import('@components/vueTabs/StickersTab.vue'),
  getComponentProps: function() {
    return {
      ...getTabProps(this),
      managers:    this.managers.appStickersManager,
      eventSource: rootScope
    };
  }
}));

export const EMOTICONS_SEARCH_ROUTES = {
  [EMOTICONS_SEARCH_ROUTE.gifs]: AppGifsSearchTab,
  [EMOTICONS_SEARCH_ROUTE.stickers]: AppStickersSearchTab
};

export function createEmoticonsSearchNavigation(options) {
  const pending = new Map();
  const routes = options.routes || EMOTICONS_SEARCH_ROUTES;

  return {
    open(kind) {
      const current = pending.get(kind);
      if(current)
        return current;

      const promise = (async() => {
        const Route = routes[kind];
        const sidebar = await options.getSidebar();
        let tab = sidebar.getTab(Route);

        if(tab) {
          const opened = await sidebar.closeTabsUntilTab(tab);
          if(opened === false)
            return false;
        }
        else {
          tab = sidebar.createTab(Route);
          await tab.open();
        }

        await sidebar.toggleSidebar(true);
        tab.focusSearch();
        return tab;
      })().finally(() => pending.delete(kind));

      pending.set(kind, promise);
      return promise;
    }
  };
}
