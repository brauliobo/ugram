import apiManagerProxy from '@lib/apiManagerProxy';
import appNavigationController from '@components/appNavigationController';
import AppSelectPeers from '@components/appSelectPeers';
import {avatarNew} from '@components/avatarNew';
import fastSmoothScroll from '@helpers/fastSmoothScroll';
import findAndSplice from '@helpers/array/findAndSplice';
import cancelEvent from '@helpers/dom/cancelEvent';
import {simulateClickEvent} from '@helpers/dom/clickEvent';
import findUpAttribute from '@helpers/dom/findUpAttribute';
import {getMiddleware} from '@helpers/middleware';
import {makeMediaSize} from '@helpers/mediaSize';
import whichChild from '@helpers/dom/whichChild';
import getDialogIndex from '@appManagers/utils/dialogs/getDialogIndex';
import {REAL_FOLDERS} from '@lib/appManagers/constants';
import {i18n} from '@lib/langPack';
import Row from '@components/row';
import {observeResize} from '@components/resizeObserver';
import {selectTarget} from '@components/horizontalMenu';
import TransitionSlider from '@components/transition';
import createTopPeersList from '@components/topPeersList';
import showLimitPopup from '@components/popups/limit';
import PickUserPopup from '@components/popups/PickUserPopup.vue';
import {
  mountPickUserFolderTabs,
  mountPickUserSolidFooter
} from '@components/popups/pickUserSolidFooter';
import {normalizePickUserMultiSelect} from '@components/popups/pickUserModel';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import deferredPromise from '@helpers/cancellablePromise';
import rootScope from '@lib/rootScope';
import overlayCounter from '@helpers/overlayCounter';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {
  shouldOpenForumTopicSelector,
  updateForwardSelection
} from '@components/popups/forwardShareSelection';

async function wrapTopicRow({peerId, threadId, middleware}) {
  const size = makeMediaSize(32, 32);
  const row = new Row({
    title: threadId ? await wrapPeerTitle({peerId, threadId}) : i18n('AllMessages'),
    clickable: true
  });
  row.container.dataset.peerId = [peerId, threadId].filter(Boolean).join('_');
  row.container.classList.add('selector-forum-topic');
  row.container.setAttribute('aria-label', row.title.textContent);
  row.container.setAttribute('role', 'button');
  row.container.tabIndex = 0;
  row.container.addEventListener('keydown', (event) => {
    if(event.repeat || (event.key !== 'Enter' && event.key !== ' ')) return;
    cancelEvent(event);
    simulateClickEvent(row.container);
  });
  const media = row.createMedia('abitbigger');
  if(threadId) {
    const avatar = avatarNew({
      peerId,
      threadId,
      middleware,
      size: size.width,
      wrapOptions: {
        middleware,
        textColor: 'primary-text-color',
        customEmojiSize: size
      }
    });
    await avatar.readyThumbPromise;
    media.append(avatar.node);
  } else {
    media.append(wrapEmojiText('💬'));
    row.container.classList.add('selector-forum-topic-all');
  }
  return row.container;
}

export default function showPickUserPopup(options) {
  const multiSelect = normalizePickUserMultiSelect(options.multiSelect);
  const selected = [];
  const tabsContainer = document.createElement('div');
  tabsContainer.classList.add('tabs-container');
  const selectorMiddlewareHelper = getMiddleware();
  const middleware = selectorMiddlewareHelper.get();
  const managers = options.managers || rootScope.managers;
  const night = overlayCounter.isDarkOverlayActive;
  const solidDisposers = [];
  let selector;
  let forumSelector;
  let transition;
  let forumNavigationItem;
  let forumPeerId;
  let isMonoforum = false;
  let busy = false;
  let canGoBack = false;
  let multiSelectMode = multiSelect;
  let selectionVersion = 0;
  let solidFooter;

  const containerProps = options.containerProps || {};
  const {class: containerClass, ref: containerRef, ...containerAttrs} = containerProps;
  const popup = createVuePopup({
    animateApp: options.animateApp,
    buttons: [{
      id: 'confirm',
      isDefault: true,
      callback: (event) => {
        const externalButton = options.btnConfirmOnEnter?.();
        if(externalButton) {
          if(!externalButton.disabled) simulateClickEvent(externalButton);
          return false;
        }
        const callback = options.footerButtonProps?.callback;
        return callback ? callback(event) : finalize();
      }
    }],
    className: 'popup-forward',
    closable: true,
    containerAttrs,
    containerClass: [options.autoHeight && 'popup-forward-auto-height', containerClass]
      .filter(Boolean).join(' '),
    containerRef,
    layoutComponent: PickUserPopup,
    navigation: options.navigation,
    overlayClosable: options.overlayClosable,
    rtl: options.rtl,
    showAvatar: false,
    testId: options.testId || 'pick-user-popup'
  });

  function layoutProps() {
    return {
      busy,
      canGoBack,
      clearSearch() {
        const activeSelector = forumSelector || selector;
        if(!activeSelector?.query) return false;
        activeSelector.clearInput();
        return true;
      },
      customFooter: !!options.footer,
      footerButtonProps: options.footerButtonProps || {},
      onBack: onBackClick,
      onMounted() {
        selector.checkForTriggers();
      },
      registerFooterButton(element) {
        options.footerButtonProps?.ref?.(element);
      },
      registerFooterMount(element) {
        if(!element || solidFooter || !options.footer) return;
        solidFooter = mountPickUserSolidFooter(element, options.footer, multiSelectMode);
        solidDisposers.push(solidFooter.dispose);
      },
      selectionVersion,
      showFooter: multiSelect !== 'disabled' || !!options.footer,
      tabsContainer,
      titleLangKey: options.titleLangKey
    };
  }

  function updateLayout() {
    popup.setLayoutProps(layoutProps());
  }

  async function finalize() {
    if(busy) return;
    busy = true;
    updateLayout();
    try {
      await options.onSelect(selected.slice());
    } catch(error) {
      busy = false;
      updateLayout();
      throw error;
    }
    busy = false;
    popup.hide();
  }

  async function onSingleSelect(sel, key, adding) {
    key = String(key);
    const [_peerId, _threadId] = key.split('_');
    const peerId = _peerId.toPeerId();
    const threadId = _threadId ? +_threadId : undefined;
    const item = {
      peerId,
      threadId: isMonoforum ? undefined : threadId,
      monoforumThreadId: isMonoforum ? threadId : undefined,
      key
    };
    const nextSelection = updateForwardSelection(selected, item, adding);
    selected.splice(0, selected.length, ...nextSelection);
    selectionVersion++;
    updateLayout();
    options.onSelectionChange?.(selected.slice());
    if((sel.multiSelect === 'enabled' && selected.length) || !selected.length) return;
    await finalize();
  }

  function onBackClick() {
    if(forumSelector) {
      const selectedTopicKeys = forumSelector.getSelected();
      const selectedParentKeys = selector.getSelected().filter((key) => key !== forumPeerId);
      if(selectedTopicKeys.length) selectedParentKeys.push(forumPeerId);
      selector.replaceSelection(selectedParentKeys);
      selector.setMultiSelectMode(forumSelector.multiSelect);
      forumSelector = undefined;
      forumPeerId = undefined;
    }
    transition?.(selector.container);
    if(forumNavigationItem) {
      appNavigationController.removeItem(forumNavigationItem);
      forumNavigationItem = undefined;
    }
    canGoBack = false;
    updateLayout();
    selector.inputSearch?.input.focus();
  }

  async function createForumSelector({peerId, placeholder, isMonoforum: nextIsMonoforum}) {
    const forumMiddlewareHelper = middleware.create();
    const forumMiddleware = forumMiddlewareHelper.get();
    const deferred = deferredPromise();
    let offsetIndex;
    let lastQuery;
    let firstRender = true;
    isMonoforum = nextIsMonoforum;
    forumPeerId = peerId;
    const selectedTopicKeys = selected
      .filter((item) => item.peerId === peerId)
      .map((item) => item.key);
    const fs = forumSelector = new AppSelectPeers({
      middleware: forumMiddleware,
      appendTo: tabsContainer,
      managers,
      rippleEnabled: false,
      night,
      multiSelect,
      showSelectedChips: options.showSelectedChips,
      placeholder,
      peerType: ['custom'],
      onChange: (_length, changes) => {
        changes.forEach(({key, add}) => void onSingleSelect(fs, key, add));
      },
      async getMoreCustom(q, requestMiddleware) {
        if(lastQuery !== q) {
          offsetIndex = undefined;
          lastQuery = q;
        }
        const limit = 20;
        const result = nextIsMonoforum ?
          await managers.monoforumDialogsStorage.getDialogs({
            parentPeerId: peerId,
            limit,
            offsetIndex
          }) :
          await managers.dialogsStorage.getDialogs({
            query: q,
            filterId: peerId,
            limit,
            skipMigrated: true,
            offsetIndex
          });
        if(!requestMiddleware()) return;
        offsetIndex = getDialogIndex(result.dialogs[result.dialogs.length - 1]);
        return {
          result: nextIsMonoforum ?
            result.dialogs.map((dialog) => dialog.peerId) :
            result.dialogs.map((forumTopic) => forumTopic.id),
          isEnd: result.isEnd
        };
      },
      async renderResultsFunc(threadIds, append) {
        if(firstRender) {
          firstRender = false;
          if(apiManagerProxy.isBotforum(peerId)) threadIds.unshift(undefined);
        }
        const elements = await Promise.all(threadIds.map((threadId) => {
          return wrapTopicRow({peerId, threadId, middleware: forumMiddleware});
        }));
        elements.forEach((element) => {
          element.prepend(fs.checkbox(fs.selected.has(element.dataset.peerId)));
        });
        fs.list[!append ? 'append' : 'prepend'](...elements);
      },
      onFirstRender: () => deferred.resolve(),
      noSearch: nextIsMonoforum && !selectedTopicKeys.length
    });
    fs.setMultiSelectMode(selector.multiSelect);
    fs.addInitial(selectedTopicKeys);
    fs.container.classList.add('tabs-tab');
    fs.container.middlewareHelper = forumMiddlewareHelper;
    if(nextIsMonoforum && fs.selectorSearch) fs.selectorSearch.inputSearch.container.classList.add('hide');
    await deferred;
    canGoBack = true;
    updateLayout();
    transition?.(fs.container);
    forumNavigationItem = {
      type: 'popup',
      onPop: onBackClick
    };
    appNavigationController.pushItem(forumNavigationItem);
    middleware.onClean(() => {
      isMonoforum = false;
      appNavigationController.removeItem(forumNavigationItem);
    });
  }

  function createFolderTabs(afterElement) {
    let menu;
    let prevId = -1;
    const mount = document.createElement('div');
    mount.classList.add('popup-forward-folder-tabs-container', 'collapsable');
    mount.dataset.testid = 'forward-share-folder-filters';
    afterElement.after(mount);
    let scrollableContext;
    const sectionContainer = selector.selectorSearch.section.container;
    const unobserve = observeResize(sectionContainer, () => {
      mount.style.top = sectionContainer.offsetHeight + 'px';
    });
    middleware.onClean(unobserve);
    const deferred = deferredPromise();
    const scrollToStart = (callback) => {
      let clicked = false;
      const onFinish = () => {
        if(clicked) return;
        clicked = true;
        callback();
      };
      fastSmoothScroll({
        container: selector.scrollable.container,
        element: selector.section.container,
        position: 'start',
        getElementPosition: ({elementPosition}) => elementPosition -
          mount.offsetHeight - sectionContainer.offsetHeight,
        startCallback: ({duration, path}) => {
          if(path >= 0) onFinish();
          else setTimeout(onFinish, Math.max(0, duration / 2));
        }
      }).finally(callback);
    };
    const onTabClick = (target, id) => selectTarget({
      target,
      id,
      tabs: menu,
      async onClick() {
        const filterId = +(target.dataset.filterId || 0);
        const available = REAL_FOLDERS.has(filterId) ||
          ((await rootScope.managers.filtersStorage.isFilterIdAvailable(filterId)) ?? true);
        if(!available) {
          showLimitPopup('folders');
          return false;
        }
        if(prevId !== -1) await new Promise((resolve) => scrollToStart(resolve));
        selector.setFolderId(filterId);
        prevId = id;
      },
      prevId,
      scrollableX: scrollableContext
    });
    const dispose = mountPickUserFolderTabs(mount, {
      scrollableProps: {
        class: 'popup-forward-folder-tabs',
        scrollableProps: {
          contextRef: (ref) => scrollableContext = ref
        }
      },
      menuProps: {
        ref: (ref) => {
          menu = ref;
          queueMicrotask(async() => {
            const first = ref.firstElementChild;
            if(first) await onTabClick(first, 0);
            deferred.resolve();
          });
        },
        onClick: (event) => {
          cancelEvent(event);
          const target = findUpAttribute(event.target, 'data-filter-id');
          if(!target) return;
          void onTabClick(target, whichChild(target));
        }
      },
      gradientProps: {
        color: 'background',
        className: 'popup-forward-folder-tabs-gradient'
      }
    });
    solidDisposers.push(dispose);
    selector.onSearchChange = (query) => mount.classList.toggle('is-collapsed', !!query);
    return deferred;
  }

  selector = new AppSelectPeers({
    ...options,
    multiSelect,
    middleware,
    appendTo: tabsContainer,
    onChange: (length, changes) => {
      changes.forEach(({key, add}) => void onSingleSelect(selector, key, add));
      options.onChange?.(length, changes);
    },
    async onSelect(peerId, adding) {
      if(!options.useTopics) return;
      const isForum = apiManagerProxy.isForum(peerId);
      const isBotforum = apiManagerProxy.isBotforum(peerId);
      const nextIsMonoforum = peerId.isAnyChat() && !isForum && !isBotforum &&
        await managers.appPeersManager.canManageDirectMessages(peerId) &&
        await managers.appPeersManager.isMonoforum(peerId);
      if(!adding && (isForum || isBotforum || nextIsMonoforum)) {
        const nextSelection = selected.filter((item) => item.peerId !== peerId);
        selected.splice(0, selected.length, ...nextSelection);
        options.onSelectionChange?.(selected.slice());
        return;
      }
      if(shouldOpenForumTopicSelector({
        useTopics: options.useTopics,
        isForum,
        isBotforum,
        isMonoforum: nextIsMonoforum
      })) {
        void createForumSelector({
          peerId,
          placeholder: options.placeholder,
          isMonoforum: nextIsMonoforum
        });
        return false;
      }
    },
    onFirstRender: () => {
      if(selector.inputSearch) selector.inputSearch.input.autofocus = true;
      updateLayout();
      popup.show(options.animate !== false);
    },
    noPlaceholder: true,
    rippleEnabled: false,
    avatarSize: 'abitbigger',
    managers,
    night,
    noInstantLoad: true,
    noSearch: options.noSearch
  });
  selector.container.classList.add('tabs-tab', 'active');
  selector.container.classList.toggle('recipient-grid', !!options.recipientGrid);
  selector.selectorSearch?.section.container.setAttribute('data-testid', 'forward-share-search');
  selector.section.container.dataset.testid = 'forward-share-recipient-list';
  const originalSetMultiSelectMode = selector.setMultiSelectMode.bind(selector);
  selector.setMultiSelectMode = (mode) => {
    originalSetMultiSelectMode(mode);
    multiSelectMode = mode;
    solidFooter?.setMultiSelect(mode);
  };
  selector.setMultiSelectMode(selector.multiSelect);

  const loadPromises = [];
  if(options.showTopPeers) {
    const {group, promise} = createTopPeersList({
      middleware,
      className: 'popup-forward-top-peers collapsable',
      modifyPeers: (peers) => {
        findAndSplice(peers, (peer) => peer.id === rootScope.myId);
        peers.unshift({id: rootScope.myId, rating: 0});
        return peers;
      }
    });
    group.container.dataset.testid = 'forward-share-recent-peers';
    selector.heightContainer.before(group.container);
    loadPromises.push(createFolderTabs(group.container));
    const previousOnSearchChange = selector.onSearchChange;
    selector.onSearchChange = (query) => {
      group.container.classList.toggle('is-collapsed', !!query);
      previousOnSearchChange?.(query);
    };
    if(multiSelect !== 'disabled') {
      promise.then(() => {
        group.list.querySelectorAll('.chatlist-chat').forEach((element) => {
          const peerId = element.dataset.peerId.toPeerId();
          element.prepend(selector.checkbox(selector.selected.has(peerId), 'white'));
        });
      });
    }
  } else if(options.recipientGrid) {
    loadPromises.push(createFolderTabs(selector.selectorSearch.section.container));
  }
  if(options.initial) selector.addInitial(options.initial);
  if(options.useTopics) {
    transition = TransitionSlider({
      content: tabsContainer,
      type: 'tabs',
      transitionTime: 150,
      animateFirst: false,
      onTransitionEnd: (id) => {
        if(!id) {
          Array.from(tabsContainer.children).forEach((element) => {
            if(element !== selector.container) {
              element.middlewareHelper?.destroy();
              element.remove();
            }
          });
        } else {
          selector.clearInput();
        }
      }
    });
    transition(selector.container);
  }
  Promise.all(loadPromises).then(() => selector.loadFirst());

  popup.setLayoutProps(layoutProps());
  popup.addEventListener('close', () => options.onClose?.());
  popup.addEventListener('closeAfterTimeout', () => {
    selector?.destroy();
    selector = undefined;
    solidDisposers.splice(0).forEach((dispose) => dispose());
    options.onCloseAfterTimeout?.();
  });
  Object.defineProperty(popup, 'selector', {get: () => selector});
  popup.getSelected = () => selected.slice();
  popup.finalize = finalize;
  return popup;
}

export async function showPickUser2Popup({
  peerType,
  filterPeerTypeBy,
  chatRightsActions,
  multiSelect,
  limit,
  limitCallback,
  titleLangKey,
  placeholder,
  exceptSelf
}) {
  return new Promise((resolve, reject) => {
    let resolved = false;
    const popup = showPickUserPopup({
      peerType,
      placeholder: placeholder || 'SelectChat',
      onSelect: (chosen) => {
        if(!chosen.length) return;
        resolved = true;
        resolve(multiSelect ? chosen.map((choice) => choice.peerId) : chosen[0].peerId);
      },
      multiSelect,
      footerButtonProps: multiSelect ? {langKey: 'Send'} : undefined,
      filterPeerTypeBy,
      chatRightsActions,
      titleLangKey,
      exceptSelf,
      onClose: () => {
        if(!resolved) reject();
      }
    });
    if(limit) popup.selector?.setLimit(limit, limitCallback);
  });
}

export async function showPickUser3Popup(
  types = ['users', 'bots', 'groups', 'channels'],
  chatRightsActions
) {
  if(!Array.isArray(types)) types = [];
  const filterPeerTypeBy = AppSelectPeers.convertPeerTypes(types);
  const peerType = ['dialogs'];
  if(types.includes('users')) peerType.push('contacts');
  if(!filterPeerTypeBy.length) throw undefined;
  return showPickUser2Popup({
    peerType,
    filterPeerTypeBy,
    chatRightsActions,
    titleLangKey: 'ShareWith'
  });
}

export function showSharingPickerPopup(options) {
  options.chatRightsActions ??= ['send_plain'];
  options.placeholder ??= 'ShareModal.Search.Placeholder';
  options.selfPresence ??= 'ChatYourSelf';
  return showPickUserPopup({
    titleLangKey: 'ShareWith',
    showTopPeers: false,
    recipientGrid: true,
    footerButtonProps: {langKey: 'Send'},
    ...options,
    peerType: ['dialogs', 'contacts']
  });
}

export function showSharingPicker2Popup(options) {
  return new Promise((resolve, reject) => {
    let resolved = false;
    showSharingPickerPopup({
      ...(options || {}),
      onSelect: (chosen) => {
        resolved = true;
        resolve(chosen[0]);
      },
      onClose: () => {
        if(!resolved) reject();
      }
    });
  });
}

export function showReplyPickerPopup(options = {}) {
  return showSharingPicker2Popup({
    placeholder: 'ReplyToDialog',
    selfPresence: 'SavedMessagesInfoQuote',
    ...options
  });
}

export function showContactPickerPopup() {
  return new Promise((resolve, reject) => {
    let resolved = false;
    showPickUserPopup({
      titleLangKey: 'Contacts',
      peerType: ['contacts'],
      placeholder: 'Search',
      onSelect: (chosen) => {
        resolved = true;
        resolve(chosen[0].peerId);
      },
      onClose: () => {
        if(!resolved) reject();
      }
    });
  });
}
