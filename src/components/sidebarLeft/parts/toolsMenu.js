import appImManager from '@lib/appImManager';
import {AppSettingsTab} from '@components/solidJsTabs';
import {
  AppContactsTab,
  AppMyStoriesTab,
  AppNewChannelTab,
  AppPowerSavingTab
} from '@components/solidJsTabs/tabs';
import createNewGroupTab from '@components/sidebarLeft/tabs/createNewGroupTab';
import I18n, {i18n} from '@lib/langPack';
import ButtonMenu from '@components/buttonMenu';
import appNavigationController from '@components/appNavigationController';
import App from '@config/app';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import sessionStorage from '@lib/sessionStorage';
import {CLICK_EVENT_NAME} from '@helpers/dom/clickEvent';
import themeController from '@helpers/themeController';
import contextMenuController from '@helpers/contextMenuController';
import {doubleRaf} from '@helpers/schedulers';
import {getInstallPrompt} from '@helpers/dom/installPrompt';
import DOCUMENT_PICTURE_IN_PICTURE_SUPPORTED from '@environment/documentPictureInPictureSupport';
import openClientPip, {closeClientPip, isClientPipOpen} from '@components/clientPip';
import liteMode from '@helpers/liteMode';
import Icon from '@components/icon';
import setBadgeContent from '@helpers/setBadgeContent';
import createBadge from '@helpers/createBadge';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import setBlankToAnchor from '@lib/richTextProcessor/setBlankToAnchor';
import AccountController from '@lib/accounts/accountController';
import {MAX_ACCOUNTS, MAX_ACCOUNTS_FREE} from '@lib/accounts/constants';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import backend from '@backend';
import host from '@/host';
import limitSymbols from '@helpers/string/limitSymbols';
import filterAsync from '@helpers/array/filterAsync';
import pause from '@helpers/schedulers/pause';
import AccountsLimitPopup from '@components/sidebarLeft/accountsLimitPopup';
import {changeAccount, supportsNativeTelegramAccountSwitch} from '@lib/accounts/changeAccount';
import {rememberPreviousAccount} from '@lib/accounts/rememberPreviousAccount';
import uiNotificationsManager from '@lib/uiNotificationsManager';
import DeferredIsUsingPasscode from '@lib/passcode/deferredIsUsingPasscode';
import {saveEncryptionKeyForHandoff} from '@lib/passcode/keyHandoff';
import createSubmenuTrigger from '@components/createSubmenuTrigger';
import isObject from '@helpers/object/isObject';
import {useAppSettings} from '@stores/appSettings';
import {FOLDER_ID_ARCHIVE, TEST_NO_STORIES} from '@backend/constants';

export async function addAccount(e) {
  const totalAccounts = await AccountController.getTotalAccounts();
  if(totalAccounts >= MAX_ACCOUNTS) {
    return;
  }
  const hasSomeonePremium = await backend.session.hasAnyAccountPremium();
  if(totalAccounts === MAX_ACCOUNTS_FREE && !hasSomeonePremium) {
    new AccountsLimitPopup().show();
    return;
  }
  await rememberPreviousAccount(getCurrentAccount());
  const isUsingPasscode = await DeferredIsUsingPasscode.isUsingPasscode();
  const openTabs = host.tabs.peekOpenCount();
  const hasNativeAccountSwitch = supportsNativeTelegramAccountSwitch();
  const newTab = e.ctrlKey || e.metaKey || (!hasNativeAccountSwitch && openTabs <= 1 && isUsingPasscode);
  if(!newTab) {
    if(!hasNativeAccountSwitch) {
      appImManager.goOffline();
      await sessionStorage.set({should_animate_auth: 1});
      const chatsPageEl = document.querySelector('.page-chats');
      chatsPageEl.classList.add('main-screen-exit');
      await doubleRaf();
      chatsPageEl.classList.add('main-screen-exiting');
      await pause(200);
    } else {
      await saveEncryptionKeyBeforeSwitchingAccounts();
    }
  }
  changeAccount(totalAccounts + 1, newTab);
}

export async function saveEncryptionKeyBeforeSwitchingAccounts() {
  const isUsingPasscode = await DeferredIsUsingPasscode.isUsingPasscode();
  if(!isUsingPasscode) {
    return;
  }
  const openTabs = host.tabs.peekOpenCount();
  openTabs <= 1 && (await saveEncryptionKeyForHandoff());
}

export function createNewChatsMenuOptions(sidebar, closeBefore, singular) {
  const closeTabsBefore = async(clb) => {
    if(closeBefore) {
      sidebar.closeEverythingInside() && (await pause(200));
    }
    clb();
  };
  const onNewGroupClick = () => {
    closeTabsBefore(() => {
      createNewGroupTab(sidebar);
    });
  };
  const onContactsClick = () => {
    closeTabsBefore(() => {
      sidebar.createTab(AppContactsTab).open();
    });
  };
  return [backend.supports('chats.channels') && {
    icon: 'newchannel',
    text: singular ? 'Channel' : 'NewChannel',
    onClick: () => {
      closeTabsBefore(() => {
        sidebar.createTab(AppNewChannelTab).open({});
      });
    }
  }, backend.supports('chats.groups') && {
    icon: 'newgroup',
    text: singular ? 'Group' : 'NewGroup',
    onClick: onNewGroupClick
  }, backend.supports('contacts') && {
    icon: 'newprivate',
    text: singular ? 'PrivateChat' : 'NewPrivateChat',
    onClick: onContactsClick
  }].filter(Boolean);
}

export function createNewChatsMenuButton(sidebar) {
  const buttons = sidebar.createNewChatsMenuOptions(false);
  const btnMenu = ButtonMenuToggle({
    direction: 'top-left',
    buttons,
    noIcon: true,
    positionPadding: {bottom: 10}
  });
  btnMenu.className = 'btn-new-menu btn-circle rp btn-corner z-depth-1 btn-menu-toggle animated-button-icon';
  btnMenu.tabIndex = -1;
  const icons = ['newchat_filled', 'close'];
  btnMenu.prepend(...icons.map((icon, idx) => Icon(icon, 'animated-button-icon-icon', 'animated-button-icon-icon-' + (idx === 0 ? 'first' : 'last'))));
  btnMenu.id = 'new-menu';
  btnMenu.hidden = !buttons.length;
  return btnMenu;
}

export function createNewChatsSubmenu(sidebar) {
  return ButtonMenu({
    buttons: sidebar.createNewChatsMenuOptions(true, true)
  });
}

export async function createMoreSubmenu(sidebar, {middleware}, closeTabsBefore, getVersionLink) {
  const toggleTheme = () => {
    const item = btns[0].element;
    const icon = item.querySelector('.tgico');
    const rect = icon.getBoundingClientRect();
    themeController.switchTheme(undefined, {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2
    });
  };
  const darkModeText = document.createElement('span');
  darkModeText.append(i18n(themeController.isNight() ? 'DisableDarkMode' : 'EnableDarkMode'));
  const animationsText = document.createElement('span');
  const btns = [{
    icon: 'darkmode',
    regularText: darkModeText,
    onClick: () => {}
  }, {
    id: 'animations-toggle',
    icon: 'animations',
    regularText: animationsText,
    onClick: () => {
      toggleAnimations();
    },
    verify: () => !liteMode.isEnabled()
  }, {
    icon: 'animations',
    text: 'LiteMode.Title',
    onClick: () => {
      closeTabsBefore(() => {
        sidebar.createTab(AppPowerSavingTab).open();
      });
    },
    verify: () => liteMode.isEnabled()
  }, {
    icon: 'aversion',
    text: 'ChatList.Menu.SwitchTo.A',
    onClick: () => {
      Promise.all([
        sessionStorage.set({kz_version: 'Z'}),
        sessionStorage.delete('tgme_sync')
      ]).then(() => {
        appNavigationController.navigateToUrl('https://web.telegram.org/a/');
      });
    },
    separator: App.isMainDomain,
    verify: () => App.isMainDomain
  }, {
    icon: 'help',
    text: 'TelegramFeatures',
    onClick: () => {
      const url = I18n.format('TelegramFeaturesUrl', true);
      appImManager.openUrl(url);
    },
    separator: !App.isMainDomain
  }, {
    icon: 'bug',
    text: 'ReportBug',
    onClick: () => {
      const a = document.createElement('a');
      setBlankToAnchor(a);
      a.href = 'https://bugs.telegram.org/?tag_ids=40&sort=time';
      document.body.append(a);
      a.click();
      setTimeout(() => {
        a.remove();
      }, 0);
    }
  }, {
    icon: 'plusround',
    text: 'PWA.Install',
    onClick: () => {
      const installPrompt = getInstallPrompt();
      installPrompt?.();
    },
    verify: () => !!getInstallPrompt()
  }, {
    icon: 'pip',
    text: isClientPipOpen() ? 'ClientPip.Exit' : 'PictureInPicture',
    onClick: () => {
      if(isClientPipOpen()) {
        closeClientPip();
      } else {
        openClientPip();
      }
    },
    verify: () => DOCUMENT_PICTURE_IN_PICTURE_SUPPORTED
  }];

  async function hasAnimations() {
    const [appSettings] = useAppSettings();
    return !appSettings.liteMode.animations;
  }

  async function initAnimationsToggleIcon() {
    updateAnimationsToggleButton(await hasAnimations());
  }

  async function toggleAnimations() {
    updateAnimationsToggleButton(!(await hasAnimations()));
    const [, setAppSettings] = useAppSettings();
    await setAppSettings('liteMode', 'animations', await hasAnimations());
  }

  async function updateAnimationsToggleButton(enabled) {
    const animationToggleButton = btns.find((button) => button.id === 'animations-toggle')?.element;
    if(!animationToggleButton) {
      return;
    }
    const icon = animationToggleButton.querySelector('.tgico');
    enabled ?
      icon?.classList.add('animations-icon-off') :
      icon?.classList.remove('animations-icon-off');
    animationsText.replaceChildren(i18n(enabled ? 'DisableAnimations' : 'EnableAnimations'));
  }

  const filtered = await filterAsync(btns, (button) => button?.verify ? button.verify() ?? false : true);
  const menu = await ButtonMenu({buttons: filtered});
  menu.append(getVersionLink());
  menu.classList.add('sidebar-tools-submenu');
  const darkModeBtn = btns[0].element;
  darkModeBtn.addEventListener(CLICK_EVENT_NAME, (e) => {
    e.stopPropagation();
    toggleTheme();
    pause(20).then(() => contextMenuController.close());
  }, true);
  initAnimationsToggleIcon();
  if(!middleware()) {
    return;
  }
  return menu;
}

export function createToolsMenu(sidebar, mountTo, positionPadding, direction = 'bottom-right') {
  const closeTabsBefore = async(clb) => {
    sidebar.closeEverythingInside() && (await pause(200));
    clb();
  };
  const btnArchive = {
    icon: 'archive',
    text: 'ArchivedChats',
    onClick: () => {
      sidebar.openArchiveTab();
    },
    verify: async() => {
      const folder = await backend.dialogs.getFolderDialogs(FOLDER_ID_ARCHIVE, false);
      const hasArchiveStories = backend.supports('stories') && await backend.stories.hasArchive();
      return !!folder.length || hasArchiveStories || !(await backend.dialogs.isDialogsLoaded(FOLDER_ID_ARCHIVE));
    }
  };
  const onContactsClick = () => {
    closeTabsBefore(() => {
      sidebar.createTab(AppContactsTab).open();
    });
  };
  const moreSubmenu = createSubmenuTrigger({
    options: {
      text: 'MultiAccount.More',
      icon: 'more'
    },
    createSubmenu: (args) => sidebar.createMoreSubmenu(args, closeTabsBefore)
  });
  const newSubmenu = createSubmenuTrigger({
    options: {
      text: 'CreateANew',
      icon: 'edit',
      verify: () => sidebar.isCollapsed() && sidebar.createNewChatsMenuOptions(false).length > 0,
      separator: true
    },
    createSubmenu: () => sidebar.createNewChatsSubmenu()
  });
  const menuButtons = [{
    icon: 'plus',
    text: 'MultiAccount.AddAccount',
    onClick: sidebar.addAccount,
    verify: async() => {
      const totalAccounts = await AccountController.getTotalAccounts();
      return totalAccounts < MAX_ACCOUNTS;
    }
  }, newSubmenu, {
    icon: 'savedmessages',
    text: 'SavedMessages',
    onClick: () => {
      setTimeout(() => {
        appImManager.setPeer({
          peerId: appImManager.myId
        });
      }, 0);
    },
    separator: true
  }, btnArchive, {
    icon: 'stories',
    text: 'MyStories.Title',
    onClick: () => {
      closeTabsBefore(() => {
        sidebar.createTab(AppMyStoriesTab).open(AppMyStoriesTab.getInitArgs());
      });
    },
    verify: () => backend.supports('stories') && !TEST_NO_STORIES
  }, backend.supports('contacts') && {
    icon: 'user',
    text: 'Contacts',
    onClick: onContactsClick
  }, {
    id: 'settings',
    icon: 'settings',
    text: 'Settings',
    separator: true,
    onClick: () => {
      closeTabsBefore(() => {
        sidebar.createTab(AppSettingsTab).open();
      });
    }
  }, moreSubmenu];

  const filteredButtons = menuButtons.filter(Boolean);
  const filteredButtonsSliced = filteredButtons.slice();
  return ButtonMenuToggle({
    direction,
    buttons: filteredButtons,
    container: mountTo,
    positionPadding,
    onOpenBefore: async() => {
      const emptyAttachMenuBots = [];
      const attachMenuBots = backend.supports('bots.miniApps') ? await Promise.race([
        pause(30).then(() => emptyAttachMenuBots),
        backend.bots.getAttachMenuBots().catch(() => emptyAttachMenuBots)
      ]) : emptyAttachMenuBots;
      const buttons = filteredButtonsSliced.slice();
      const attachMenuBotsButtons = attachMenuBots
        .filter((attachMenuBot) => backend.model.peer.showInSideMenu(attachMenuBot))
        .map((attachMenuBot) => {
          const icon = backend.model.media.attachMenuBotIcon(attachMenuBot);
          const botDetails = backend.model.peer.attachMenuBot(attachMenuBot);
          return {
            regularText: wrapEmojiText(botDetails.shortName),
            onClick: () => {
              appImManager.openWebApp({
                attachMenuBot,
                botId: botDetails.peerId,
                isSimpleWebView: true,
                fromSideMenu: true
              });
            },
            iconDoc: icon?.icon,
            new: backend.model.peer.needsSideMenuDisclaimer(attachMenuBot) || backend.model.peer.isAttachMenuBotInactive(attachMenuBot)
          };
        });

      function wrapUserName(user) {
        if(!isObject(user)) {
          return '' + user;
        }
        let name = backend.model.peer.firstName(user);
        const lastName = backend.model.peer.lastName(user);
        if(lastName) {
          name += ' ' + lastName;
        }
        name = limitSymbols(name, 15, 18);
        return wrapEmojiText(name);
      }

      const targetIdx = buttons.findIndex((btn) => btn.id === 'settings');
      buttons[targetIdx].separator = !!attachMenuBotsButtons.length;
      buttons.splice(targetIdx, 0, ...attachMenuBotsButtons);
      buttons[targetIdx].separator = true;

      const [totalAccounts, notificationsCount] = await Promise.all([
        AccountController.getTotalAccounts(),
        uiNotificationsManager.getNotificationsCountForAllAccounts()
      ]);
      const accountButtons = [];
      for(let i = 1; i <= totalAccounts; i++) {
        const accountNumber = i;
        if(accountNumber === getCurrentAccount()) {
          const user = await backend.users.getSelf();
          accountButtons.push({
            avatarInfo: {
              accountNumber: getCurrentAccount(),
              peerId: backend.session.peekMyId().toPeerId(),
              active: true
            },
            regularText: wrapUserName(user),
            onClick: () => {
              closeTabsBefore(() => {
                sidebar.createTab(AppSettingsTab).open();
              });
            }
          });
        } else {
          const otherBackend = backend.forAccount(accountNumber);
          const accountData = await AccountController.get(accountNumber);
          const peerId = accountData.userId?.toPeerId();
          const user = await otherBackend.users.getSelf();
          const content = document.createElement('span');
          content.append(wrapUserName(user || peerId));
          if(notificationsCount[accountNumber]) {
            const badge = createBadge('span', 20, 'primary');
            setBadgeContent(badge, '' + notificationsCount[accountNumber]);
            content.append(badge);
          }
          accountButtons.push({
            avatarInfo: {
              accountNumber,
              peerId,
              peer: user
            },
            className: 'btn-menu-account-item',
            regularText: content,
            onClick: async(e) => {
              const newTab = e.ctrlKey || e.metaKey;
              if(!newTab) {
                if(!supportsNativeTelegramAccountSwitch()) {
                  appImManager.goOffline();
                  const chatListEl = document.querySelector('.chatlist-container')?.firstElementChild;
                  chatListEl.classList.add('chatlist-exit');
                  await doubleRaf();
                  chatListEl.classList.add('chatlist-exiting');
                  await pause(200);
                }
                await sidebar.saveEncryptionKeyBeforeSwitchingAccounts();
              }
              changeAccount(accountNumber, newTab);
            }
          });
        }
      }
      buttons.splice(0, 0, ...accountButtons);
      filteredButtons.splice(0, filteredButtons.length, ...buttons);
    },
    onOpen: () => {
      moreSubmenu.onOpen();
      newSubmenu.onOpen();
      btnArchive.element?.append(sidebar.archivedCount);
    },
    onClose: () => {
      moreSubmenu.onClose();
      newSubmenu.onClose();
    },
    noIcon: true
  });
}
