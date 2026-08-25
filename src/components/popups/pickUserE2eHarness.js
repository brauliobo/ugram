import PickUserPopup from '@components/popups/PickUserPopup.vue';
import {createForwardFooterController} from '@components/popups/forwardShareSelection';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';

function createSelector({folders, multi, onActivate}) {
  const tabsContainer = document.createElement('div');
  tabsContainer.className = 'tabs-container';
  const selector = document.createElement('div');
  selector.className = 'selector active recipient-grid';
  const search = document.createElement('input');
  search.className = 'selector-search-input';
  search.type = 'search';
  search.autofocus = true;
  search.setAttribute('aria-label', 'Search');
  const list = document.createElement('div');
  list.className = 'chatlist';
  const recipient = document.createElement('button');
  recipient.className = 'row selector-recipient-grid-card';
  recipient.dataset.peerId = '1';
  recipient.type = 'button';
  recipient.setAttribute('aria-label', 'Saved Messages');
  recipient.setAttribute('aria-pressed', 'false');
  const avatarContainer = document.createElement('span');
  avatarContainer.className = 'selector-recipient-grid-avatar-container';
  const avatar = document.createElement('span');
  avatar.className = 'selector-recipient-grid-avatar';
  avatar.textContent = 'SM';
  const title = document.createElement('span');
  title.className = 'selector-recipient-grid-title';
  title.textContent = 'Saved Messages';
  avatarContainer.append(avatar);
  recipient.append(avatarContainer, title);
  recipient.addEventListener('click', () => onActivate(recipient, multi));
  list.append(recipient);
  const folderTarget = document.createElement('div');
  folderTarget.className = 'popup-forward-folder-tabs-container';
  folderTarget.dataset.testid = 'forward-share-folder-filters';
  selector.append(search);
  if(folders) selector.append(folderTarget);
  selector.append(list);
  tabsContainer.append(selector);
  return {folderTarget, recipient, search, tabsContainer};
}

function createFoldersAdapter() {
  const title = (text) => ({_: 'textWithEntities', entities: [], text});
  const snapshot = {
    folderItems: [
      {chatsCount: 1, filter: {id: 0, pFlags: {}, title: title('All Chats')}, id: 0, notifications: {count: 1, muted: false}},
      {chatsCount: 1, filter: {id: 2, pFlags: {}, title: title('Work')}, id: 2, notifications: {count: 4, muted: true}}
    ],
    isPremium: true,
    selectedFolderId: 0
  };
  return {
    getSnapshot: () => snapshot,
    subscribe() {
      return () => {};
    }
  };
}

export function mountPickUserE2E() {
  const calls = [];
  let closeCount = 0;
  const launcher = document.createElement('button');
  launcher.dataset.testid = 'pick-user-launcher';
  launcher.textContent = 'Open picker';
  document.body.append(launcher);

  const state = {
    calls,
    launcher,
    show({customFooter = false, folders = false, multi = true, rtl = false} = {}) {
      launcher.focus();
      let selected = false;
      let selectionVersion = 0;
      let popup;
      let selector;
      const footerController = createForwardFooterController({
        canCopyLink: false,
        copyLink: () => calls.push('copy-link'),
        getStarsAmountByPeer: () => new Map([[1, 2]]),
        maxMessageLength: 10,
        messageCount: 1,
        send: () => {
          calls.push('footer-send');
          popup.hide();
        },
        setSendButton() {}
      });
      const layoutProps = () => ({
        busy: false,
        canGoBack: false,
        clearSearch() {
          if(!selector.search.value) return false;
          selector.search.value = '';
          selector.search.dispatchEvent(new Event('input', {bubbles: true}));
          return true;
        },
        folderTabs: folders ? {
          adapter: createFoldersAdapter(),
          controller: {
            select(id) {
              calls.push(`folder:${id}`);
              return true;
            }
          },
          target: selector.folderTarget
        } : undefined,
        footer: customFooter ? {controller: footerController, type: 'forward-message'} : undefined,
        footerButtonProps: multi ? {langKey: 'Send'} : {},
        onBack() {},
        selectedCount: selected ? 1 : 0,
        selectionVersion,
        showFooter: multi || customFooter,
        tabsContainer: selector?.tabsContainer,
        titleLangKey: 'ShareTo'
      });
      selector = createSelector({
        folders,
        multi,
        onActivate: (recipient) => {
          selected = !selected;
          recipient.setAttribute('aria-pressed', String(selected));
          selectionVersion++;
          footerController.setSelectedPeerIds(selected ? [1] : []);
          popup.setLayoutProps(layoutProps());
          if(!multi && selected) {
            calls.push('select:1');
            popup.hide();
          }
        }
      });
      popup = createVuePopup({
        animateApp: false,
        buttons: [{
          id: 'confirm',
          isDefault: true,
          callback: () => {
            if(selected) calls.push('select:1');
          }
        }],
        className: 'popup-forward',
        closable: true,
        layoutComponent: PickUserPopup,
        layoutProps: layoutProps(),
        navigation: false,
        rtl,
        showAvatar: false,
        testId: 'fixture-pick-user'
      });
      popup.addEventListener('close', () => closeCount++);
      popup.show(false);
    },
    snapshot() {
      return {calls: [...calls], closeCount};
    },
    destroy() {
      document.querySelectorAll('.vue-popup-host').forEach((host) => host.remove());
      launcher.remove();
      delete window.__pickUserE2E;
    }
  };
  window.__pickUserE2E = state;
  return state;
}
