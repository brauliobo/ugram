import {TopPeerCategory} from '@backend/model';
import appImManager from '@lib/appImManager';
import {setAppSidebarLeft} from '@components/sidebarLeft/getAppSidebarLeft';
import InputSearch from '@components/inputSearch';
import SidebarSlider from '@components/slider';
import {MOUNT_CLASS_TO} from '@config/debug';
import {AppSettingsTab} from '@components/solidJsTabs';
import {
  AppActiveSessionsTab,
  AppArchivedTab,
  AppCallsTab,
  AppChatFoldersTab,
  AppContactsTab,
  AppEditFolderTab,
  AppPrivacyBirthdayTab
} from '@components/solidJsTabs/tabs';
import {i18n} from '@lib/langPack';
import {IS_APPLE} from '@environment/userAgent';
import appNavigationController from '@components/appNavigationController';
import {routeFromSidebarTab} from '@helpers/appRouter';
import {createUgramUpdateController} from '@/ugram/updateManager';
import App from '@config/app';
import {attachClickEvent, CLICK_EVENT_NAME, simulateClickEvent} from '@helpers/dom/clickEvent';
import ButtonIcon from '@components/buttonIcon';
import noop from '@helpers/noop';
import ripple from '@components/ripple';
import lastItem from '@helpers/array/lastItem';
import formatNumber from '@helpers/number/formatNumber';
import contextMenuController from '@helpers/contextMenuController';
import appDialogsManager from '@lib/appDialogsManager';
import mediaSizes from '@helpers/mediaSizes';
import updateColumnWidths, {setOpenTabsLeftSidebar} from '@helpers/updateColumnWidths';
import installColumnResize from '@helpers/installColumnResize';
import {fastRaf} from '@helpers/schedulers';
import setBadgeContent from '@helpers/setBadgeContent';
import createBadge from '@helpers/createBadge';
import setBlankToAnchor from '@lib/richTextProcessor/setBlankToAnchor';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import pause from '@helpers/schedulers/pause';
import uiNotificationsManager from '@lib/uiNotificationsManager';
import {renderFoldersSidebarContent} from '@components/sidebarLeft/foldersSidebarContent';
import {DESKTOP_BOTTOM_BAR_LABELS} from '@components/vueTabs/settingsModel';
import {mountVueRegion, VueRegionMode} from '@/vue';
import DesktopBottomBar from '@/vue/sidebar/DesktopBottomBar.vue';
import SettingsSliderPopup from '@components/sidebarLeft/settingsSliderPopup';
import tsNow from '@helpers/tsNow';
import userPreferences from '@lib/userPreferences';
import {toastNew} from '@components/toast';
import useHasFoldersSidebar, {
  useFoldersSidebarShown,
  useHasOpenLeftTabs,
  useIsLeftSearchActive,
  useIsSidebarCollapsed
} from '@stores/foldersSidebar';
import {useCollapsedCommunityDialogsKey} from '@stores/communities';
import {
  addAccount,
  createMoreSubmenu,
  createNewChatsMenuButton,
  createNewChatsMenuOptions,
  createNewChatsSubmenu,
  createToolsMenu,
  saveEncryptionKeyBeforeSwitchingAccounts
} from '@components/sidebarLeft/parts/toolsMenu';
import {setupHeaderWidgets} from '@components/sidebarLeft/parts/headerWidgets';
import backend, {BACKEND_EVENTS} from '@backend';
import {FOLDER_ID_ARCHIVE} from '@backend/constants';
import host, {HOST_EVENTS} from '@/host';

export const LEFT_COLUMN_ACTIVE_CLASSNAME = 'is-left-column-shown';

function subscribeAccessor(accessor, listener) {
  const update = () => listener(accessor());
  update();
  return accessor.subscribe(update);
}

export class AppSidebarLeft extends SidebarSlider {
  get isSearchActive() {
    return useIsLeftSearchActive()[0]();
  }

  set isSearchActive(value) {
    useIsLeftSearchActive()[1](value);
  }

  constructor() {
    super({
      sidebarEl: document.getElementById('column-left'),
      navigationType: 'left'
    });
    this.searchGroups = {};
    this.isAnimatingCollapse = false;
    this.closeTabsBeforeToken = 0;

    this.onSomethingOpenInsideChange = (force = false) => {
      const wasFloating = this.sidebarEl.classList.contains('has-open-tabs');
      const isFloating = force || this.hasSomethingOpenInside();
      const isCollapsed = this.isCollapsed();
      const hasRealTabs = this.hasTabsInNavigation();
      const settingsOpen = this.hasTab(AppSettingsTab);
      this.sidebarEl.classList.toggle('has-open-tabs', isFloating);
      this.sidebarEl.classList.toggle('has-real-tabs', hasRealTabs);
      this.sidebarEl.classList.toggle('has-forum-open', !!appDialogsManager.forumTab);
      const desktopNavigationId = settingsOpen ? 'settings' :
        this.hasTab(AppCallsTab) ? 'calls' :
          this.hasTab(AppContactsTab) ? 'contacts' : 'chats';
      this.setDesktopBottomBarSelection(desktopNavigationId);
      document.documentElement.classList.toggle('is-ugram-settings-open', settingsOpen && this.isSwiftDesktopPresentation());
      if(appDialogsManager.forumTab) {
        appDialogsManager.forumTab.container.inert = hasRealTabs;
      }
      useHasOpenLeftTabs()[1](isFloating);
      setOpenTabsLeftSidebar(isFloating);
      const topTab = lastItem(this.getHistory());
      const sidebarRoute = routeFromSidebarTab(topTab) || (this.isSearchActive ? {resource: 'search'} : null);
      appNavigationController.syncRoute?.(sidebarRoute || appNavigationController.getBaseChatRoute?.());
      if(!isCollapsed && !this.hasSomethingOpenInside()) {
        pause(300).then(() => {
          host.events.emit(HOST_EVENTS.RESIZING_LEFT_SIDEBAR);
        });
        return;
      }
      if(wasFloating === isFloating) {
        return;
      }
      const ANIMATION_TIME = 200;
      const DELAY_AFTER_ANIMATION = 150;
      if(isFloating) {
        this.sidebarEl.classList.add('force-hide-large-content', 'force-hide-menu', 'force-chatlist-thin');
        !this.isSearchActive && this.sidebarEl.classList.add('force-hide-search');
        this.isAnimatingCollapse = true;
        pause(ANIMATION_TIME + DELAY_AFTER_ANIMATION).then(() => {
          this.isAnimatingCollapse = false;
          this.sidebarEl.classList.remove('force-hide-large-content', 'force-hide-menu', 'force-hide-search', 'force-chatlist-thin');
        });
        if(!appDialogsManager.forumTab) {
          appDialogsManager.xd?.toggleAvatarUnreadBadges(false, undefined);
        }
      } else {
        this.sidebarEl.classList.add('force-fixed', 'hide-add-folders', 'force-chatlist-thin');
        this.isAnimatingCollapse = true;
        pause(ANIMATION_TIME + DELAY_AFTER_ANIMATION).then(() => {
          this.sidebarEl.classList.remove('force-fixed', 'hide-add-folders', 'force-chatlist-thin');
          appDialogsManager.xd.toggleAvatarUnreadBadges(true, undefined);
          pause(200).then(() => {
            this.isAnimatingCollapse = false;
          });
        });
      }
    };

    this.addAccount = (e) => addAccount(e);
  }

  construct() {
    this.chatListContainer = document.getElementById('chatlist-container');
    this.inputSearch = new InputSearch({oldStyle: true});
    this.inputSearch.input.placeholder = ' ';
    const sidebarHeader = this.sidebarEl.querySelector('.item-main .sidebar-header');
    sidebarHeader.append(this.inputSearch.container);
    this.backBtn = this.sidebarEl.querySelector('.sidebar-back-button');
    this.toolsBtn = this.createToolsMenu();
    this.toolsBtn.classList.add('sidebar-tools-button');
    this.totalNotificationsCount = createBadge('span', 20, 'primary');
    this.totalNotificationsCount.classList.add('sidebar-tools-button-notifications');
    this.toolsBtn.append(this.totalNotificationsCount);

    const mainMiddleware = this.middlewareHelper.get();
    renderFoldersSidebarContent(document.getElementById('main-columns'), mainMiddleware);
    pause(1000).then(() => {
      this.sidebarEl.classList.add('can-menu-have-z-index');
    });

    host.events.on(HOST_EVENTS.NOTIFICATION_COUNT_UPDATE, async() => {
      const notificationsCount = await uiNotificationsManager.getNotificationsCountForAllAccounts();
      const count = Object.entries(notificationsCount).reduce((prev, [accountNumber, count]) => prev +
        (+accountNumber !== getCurrentAccount() ? count || 0 : 0), 0);
      [this.totalNotificationsCount].forEach((el) => {
        setBadgeContent(el, '' + (count || ''));
      });
    });

    this.backBtn.parentElement.insertBefore(this.toolsBtn, this.backBtn);
    this.buttonsContainer = this.backBtn.parentElement;
    this.newBtnMenu = this.createNewChatsMenuButton();
    sidebarHeader.nextElementSibling.append(this.newBtnMenu);

    this.updateBtn = document.createElement('div');
    this.updateBtn.className = 'btn-circle rp btn-corner z-depth-1 btn-update is-hidden';
    this.updateBtn.tabIndex = -1;
    ripple(this.updateBtn);
    this.updateBtn.append(i18n('Update'));
    attachClickEvent(this.updateBtn, () => {
      if(this.updateBtn.classList.contains('is-hidden')) {
        return;
      }
      void this.updateController?.applyUpdate?.();
    });
    sidebarHeader.nextElementSibling.append(this.updateBtn);
    this.inputSearch.input.addEventListener('focus', () => this.initSearch(), {once: true});

    this.archivedCount = createBadge('span', 24, 'gray');
    this.archivedCount.classList.add('archived-count');
    let archiveCountGeneration = 0;
    const updateArchivedCount = async() => {
      const generation = ++archiveCountGeneration;
      const {unreadCount} = await backend.folders.getUnreadCount(FOLDER_ID_ARCHIVE, true);
      if(generation !== archiveCountGeneration) {
        return;
      }
      setBadgeContent(this.archivedCount, unreadCount ? '' + formatNumber(unreadCount, 1) : '');
    };
    backend.events.on(BACKEND_EVENTS.FOLDER_UNREAD, (folder) => {
      if(folder.id === FOLDER_ID_ARCHIVE) {
        void updateArchivedCount().catch(noop);
      }
    });
    this.sidebarSubscriptions ||= [];
    this.sidebarSubscriptions.push(subscribeAccessor(useCollapsedCommunityDialogsKey(), () => {
      void updateArchivedCount().catch(noop);
    }));

    setupHeaderWidgets(this, sidebarHeader);

    if(backend.supports('contacts')) backend.contacts.getTopPeers(TopPeerCategory.PEOPLE);
    this.initNavigation();

    this.updateController = createUgramUpdateController({
      onUpdateAvailable: () => {
        this.hasUpdate = true;
        if(!this.newBtnMenu.classList.contains('is-hidden')) {
          this.updateBtn.classList.remove('is-hidden');
        }
      }
    });
    this.updateController.start();

    this.onResize = () => {
      this.rect = this.tabsContainer.getBoundingClientRect();
      updateColumnWidths();
      this.updateDesktopNavigationPresentation();
    };
    mediaSizes.addEventListener('resize', this.onResize);
    fastRaf(this.onResize);

    this.searchTriggerWhenCollapsed = document.createElement('div');
    this.searchTriggerWhenCollapsed.className = 'sidebar-header-search-trigger';
    this.searchTriggerWhenCollapsed.append(ButtonIcon('search'));
    this.searchTriggerWhenCollapsed.addEventListener('click', () => {
      this.initSearch().open();
    });
    this.buttonsContainer.parentElement.prepend(this.searchTriggerWhenCollapsed);

    const [hasFoldersSidebar] = useHasFoldersSidebar();
    const [isCollapsed] = useIsSidebarCollapsed();
    const [hasOpenLeftTabs] = useHasOpenLeftTabs();
    const updateSearchTriggerVisibility = () => {
      const visible = hasFoldersSidebar() && isCollapsed() && !hasOpenLeftTabs();
      this.searchTriggerWhenCollapsed.classList.toggle('is-visible', visible);
    };
    this.sidebarSubscriptions.push(
      subscribeAccessor(hasFoldersSidebar, updateSearchTriggerVisibility),
      subscribeAccessor(isCollapsed, updateSearchTriggerVisibility),
      subscribeAccessor(hasOpenLeftTabs, updateSearchTriggerVisibility)
    );

    const [foldersSidebarShown] = useFoldersSidebarShown();
    const [isLeftSearchActive] = useIsLeftSearchActive();
    const animatedMenuIcon = this.buttonsContainer.firstElementChild;
    const updateNavigationButtons = () => {
      const showBack = foldersSidebarShown() || isLeftSearchActive();
      this.toolsBtn.classList.toggle('is-visible', !showBack);
      this.backBtn.classList.toggle('is-visible', showBack);
      animatedMenuIcon.classList.toggle('state-back', showBack);
    };
    this.sidebarSubscriptions.push(
      subscribeAccessor(foldersSidebarShown, updateNavigationButtons),
      subscribeAccessor(isLeftSearchActive, updateNavigationButtons)
    );

    const sidebarOverlay = document.querySelector('.sidebar-left-overlay');
    sidebarOverlay.addEventListener('click', () => {
      this.closeEverythingInside();
    });
    this.initSidebarResize();
    this.createDesktopBottomBar();
    appDialogsManager.onSomeDrawerToggle = () => {
      this.onSomethingOpenInsideChange();
    };
  }

  initNavigation() {
    const navigationItem = {
      type: 'global-search-focus',
      onPop: () => {
        setTimeout(() => {
          if(this.isAnimatingCollapse) {
            return;
          }
          this.initSearch().open();
        }, 0);
        return false;
      },
      noHistory: true
    };
    appNavigationController.removeByType('global-search-focus');
    appNavigationController.pushItem(navigationItem);
  }

  isCollapsed() {
    if(mediaSizes.isLessThanFloatingLeftSidebar) {
      return false;
    }
    return this.sidebarEl.classList.contains('is-collapsed');
  }

  hasFoldersSidebar() {
    return document.body.classList.contains('has-folders-sidebar');
  }

  onCollapsedChange(canShowCtrlFTip = false) {
    this.chatListContainer.parentElement.classList.toggle('fade', this.isCollapsed());
    this.chatListContainer.parentElement.classList.toggle('zoom-fade', !this.isCollapsed());
    appDialogsManager.xd.toggleAvatarUnreadBadges(this.isCollapsed(), undefined);
    const [hasFoldersSidebar] = useHasFoldersSidebar();
    if(canShowCtrlFTip && this.isCollapsed() && !hasFoldersSidebar()) {
      this.showCtrlFTip();
    }
    if(!this.isCollapsed()) {
      appDialogsManager.resizeStoriesList?.();
    }
  }

  hasSomethingOpenInside() {
    return this.hasTabsInNavigation() || this.isSearchActive || !!appDialogsManager.forumTab;
  }

  closeEverythingInside() {
    this.closeSearch();
    appDialogsManager.toggleForumTab();
    return this.closeAllTabs();
  }

  async closeEverythingInsideNaturally() {
    if(!(await this.closeAllTabsNaturally())) {
      return false;
    }
    if(this.isSearchActive) {
      this.closeSearch();
    }
    appDialogsManager.toggleForumTab();
    return true;
  }

  showCtrlFTip() {
    const DATE_KEY = 'ctrlf-toast-to-show-again';
    const uiHints = userPreferences.getNamespace('uiHints', {fallback: null});
    let showAgain = Number(uiHints?.ctrlFToastShowAgain);
    if(!Number.isFinite(showAgain) || !showAgain) {
      try {
        showAgain = parseInt(localStorage.getItem(DATE_KEY));
      } catch(_err) {
        showAgain = NaN;
      }
    }
    const now = tsNow(true);
    if(showAgain && now < showAgain) {
      return;
    }
    toastNew({
      langPackKey: IS_APPLE ? 'CtrlFSearchTipMac' : 'CtrlFSearchTip'
    });
    const waitSeconds = (Math.round(Math.random() * 7 * 7) + 7) * 24 * 60 * 60;
    userPreferences.patchNamespace('uiHints', {ctrlFToastShowAgain: now + waitSeconds});
  }

  hasTab(tabConstructor) {
    return !!this.getTab(tabConstructor);
  }

  isSwiftDesktopPresentation() {
    return document.documentElement.classList.contains('is-ugram-ux-swift') && !mediaSizes.isLessThanFloatingLeftSidebar;
  }

  setDesktopBottomBarSelection(selectedId) {
    this.desktopBottomBarRegion?.instance.setSelectedId(selectedId);
    this.desktopBottomBarButtons?.forEach((button, id) => {
      const selected = id === selectedId;
      button.classList.toggle('is-selected', selected);
      if(selected) {
        button.setAttribute('aria-current', 'page');
      } else {
        button.removeAttribute('aria-current');
      }
    });
  }

  updateDesktopNavigationPresentation() {
    const desktop = this.isSwiftDesktopPresentation();
    this.toolsBtn.classList.add('sidebar-tools-button');
    this.desktopBottomBarRegion?.instance.setDesktop(desktop);
    this.desktopBottomBar?.toggleAttribute('inert', !desktop);
    if(this.desktopBottomBar) {
      this.desktopBottomBar.setAttribute('aria-hidden', '' + !desktop);
    }
  }

  createDesktopBottomBar() {
    const items = [];
    const addButton = (id, icon, label, onClick) => {
      items.push({id, icon, label, onClick});
    };
    addButton('contacts', 'user', DESKTOP_BOTTOM_BAR_LABELS[0], () => {
      this.openDesktopNavigationTab(AppContactsTab);
    });
    addButton('calls', 'phone', DESKTOP_BOTTOM_BAR_LABELS[1], () => {
      this.openDesktopNavigationTab(AppCallsTab);
    });
    addButton('chats', 'message', DESKTOP_BOTTOM_BAR_LABELS[2], () => {
      this.openChats();
    });
    addButton('settings', 'settings', DESKTOP_BOTTOM_BAR_LABELS[3], () => {
      this.openDesktopNavigationTab(AppSettingsTab);
    });
    const host = document.createElement('div');
    const desktop = this.isSwiftDesktopPresentation();
    this.desktopBottomBarRegion = mountVueRegion({
      component: DesktopBottomBar,
      mode: VueRegionMode.PURE_VAPOR,
      target: host,
      props: {
        items,
        initialSelectedId: 'chats',
        desktop
      }
    });
    const elements = this.desktopBottomBarRegion.instance.getElements();
    const bottomBar = this.desktopBottomBar = elements.bottomBar;
    this.desktopBottomBarButtons = new Map();
    elements.buttons.forEach((button, id) => {
      button.dataset.navigationId = id;
      this.desktopBottomBarButtons.set(id, button);
    });
    this.sidebarEl.append(bottomBar);
    this.setDesktopBottomBarSelection('chats');
    this.updateDesktopNavigationPresentation();
  }

  initSidebarResize() {
    this.onTabsCountChange = () => {
      this.onSomethingOpenInsideChange();
    };
    installColumnResize({
      columnEl: this.sidebarEl,
      side: 'left',
      isCollapsed: () => this.isCollapsed(),
      setCollapsed: (collapsed) => {
        useIsSidebarCollapsed()[1](collapsed);
      },
      onCollapsedChange: () => this.onCollapsedChange(true),
      preventCollapse: () => this.hasSomethingOpenInside(),
      onSwipeTick: () => appImManager.adjustChatPatternBackground()
    });
  }

  createToolsMenu(mountTo, positionPadding, direction = 'bottom-right') {
    return createToolsMenu(this, mountTo, positionPadding, direction);
  }

  saveEncryptionKeyBeforeSwitchingAccounts() {
    return saveEncryptionKeyBeforeSwitchingAccounts();
  }

  createMoreSubmenu(args, closeTabsBefore) {
    return createMoreSubmenu(this, args, closeTabsBefore, getVersionLink);
  }

  createNewChatsMenuOptions(closeBefore, singular) {
    return createNewChatsMenuOptions(this, closeBefore, singular);
  }

  createNewChatsMenuButton() {
    return createNewChatsMenuButton(this);
  }

  createNewChatsSubmenu() {
    return createNewChatsSubmenu(this);
  }

  initSearch() {
    if(this._searchHandle) {
      return this._searchHandle;
    }
    const load = () => {
      if(!this._searchModulePromise) {
        this._searchModulePromise = import('@components/sidebarLeft/parts/search').then((mod) => {
          this._searchModule = mod;
          this._searchHandle = mod.initSidebarSearch(this);
          return this._searchHandle;
        });
      }
      return this._searchModulePromise;
    };
    const promise = load();
    return {
      open: (...args) => promise.then((handle) => handle.open(...args)),
      openWithArchive: (...args) => promise.then((handle) => handle.openWithArchive(...args)),
      openWithPeerId: (...args) => promise.then((handle) => handle.openWithPeerId(...args))
    };
  }

  watchChannelsTabVisibility(listenerSetter) {
    if(this._searchModule) {
      return this._searchModule.watchChannelsTabVisibility(this, listenerSetter);
    }
    return import('@components/sidebarLeft/parts/search').then((mod) => {
      this._searchModule = mod;
      return mod.watchChannelsTabVisibility(this, listenerSetter);
    });
  }

  closeSearch() {
    if(!this.isSearchActive) {
      return;
    }
    simulateClickEvent(this.backBtn);
  }

  createTab(ctor, destroyable = true, doNotAppend) {
    const ctorsToOpenInPopup = [AppSettingsTab, AppEditFolderTab, AppChatFoldersTab];
    if(this.isCollapsed() &&
      !this.isSwiftDesktopPresentation() &&
      !mediaSizes.isLessThanFloatingLeftSidebar &&
      ctorsToOpenInPopup.includes(ctor)) {
      const popup = new SettingsSliderPopup();
      popup.show();
      return popup.slider.createTab(ctor, destroyable, doNotAppend);
    }
    return super.createTab(ctor, destroyable, doNotAppend);
  }

  addTab(tab) {
    super.addTab(tab);
    if(!tab.container.classList.contains('item-main')) {
      tab.container.classList.add('item-secondary');
    }
  }

  async selectTab(id) {
    const selected = await super.selectTab(id);
    if(selected) {
      this.onSomethingOpenInsideChange();
    }
    return selected;
  }

  openDesktopNavigationTab(ctor) {
    const existingTab = this.getTab(ctor);
    if(existingTab) {
      if(lastItem(this.getHistory()) === existingTab) {
        this.onSomethingOpenInsideChange();
        return;
      }
      void this.closeTabsUntilTab(existingTab).then(() => {
        this.onSomethingOpenInsideChange();
      });
      return;
    }
    this.closeTabsBefore(() => {
      this.createTab(ctor).open();
    });
  }

  async closeTabsBefore(clb) {
    const token = ++this.closeTabsBeforeToken;
    this.closeEverythingInside() && (await pause(200));
    if(token !== this.closeTabsBeforeToken) {
      return;
    }
    clb();
  }

  openChats() {
    this.closeTabsBeforeToken++;
    this.closeEverythingInside();
    this.setDesktopBottomBarSelection('chats');
  }

  openArchiveTab() {
    this.closeTabsBefore(() => {
      this.createTab(AppArchivedTab).open({});
    });
  }

  openSettingsTab() {
    this.openDesktopNavigationTab(AppSettingsTab);
  }

  openContactsTab() {
    this.openDesktopNavigationTab(AppContactsTab);
  }

  openGlobalSearch() {
    if(lastItem(this.getHistory()) instanceof AppArchivedTab) {
      this.openArchiveSearch();
      return;
    }
    this.initSearch().open();
  }

  async openArchiveSearch() {
    await pause(0);
    this.closeTabsBefore(() => {
      this.initSearch().openWithArchive();
    });
  }

  openActiveSessions(authorizations) {
    this.createTab(AppActiveSessionsTab).open({authorizations});
  }

  openPrivacyBirthday() {
    this.createTab(AppPrivacyBirthdayTab).open();
  }
}

const sidebarElement = document.getElementById('column-left');
const appSidebarLeft = sidebarElement ? new AppSidebarLeft() : undefined;
if(appSidebarLeft) {
  setAppSidebarLeft(appSidebarLeft);
  MOUNT_CLASS_TO.appSidebarLeft = appSidebarLeft;
}

export default appSidebarLeft;

function getVersionLink() {
  const btnMenuFooter = document.createElement('a');
  btnMenuFooter.href = 'https://github.com/brauliobo/ugram/blob/master/CHANGELOG.md';
  setBlankToAnchor(btnMenuFooter);
  btnMenuFooter.classList.add('btn-menu-footer');
  btnMenuFooter.addEventListener(CLICK_EVENT_NAME, (e) => {
    e.stopPropagation();
    contextMenuController.close();
  });
  const t = document.createElement('span');
  t.classList.add('btn-menu-footer-text');
  t.textContent = `Ugram ${App.version} (${App.build})`;
  btnMenuFooter.append(t);
  return btnMenuFooter;
}
