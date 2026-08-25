import {mountVueRegion, VueRegionMode} from '@/vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import {getCommunityPeerSubtitle} from '@components/communities/communityPeerStatus';
import createContextMenu from '@helpers/dom/createContextMenu';
import {appendContent} from '@helpers/dom/appendContent';
import createCommunityDialogElement from '@components/autonomousDialogList/createCommunityDialogElement';
import appDialogsManager from '@lib/appDialogsManager';
import {getPeer} from '@stores/peers';
import {communitiesStore} from '@stores/communities';
import {mountCommunityAvatar} from '@components/communities/communityAvatar';
import styles from '@components/communities/communityPeerDialogList.module.scss';
import sharedStyles from '@components/communities/communityShared.module.scss';
import {observeSolidCompatibility, registerSolidCompatibilityCleanup} from '@lib/solidjs/compatibilityBoundary';
import {i18n} from '@lib/langPack';

function getClassTokens(value) {
  return value?.split(/\s+/).filter(Boolean) || [];
}

function isMiddleware(value) {
  return typeof value === 'function';
}

function createFallbackAvatar(target, peerId, size, title) {
  const element = document.createElement('span');
  element.className = 'avatar avatar-like identity-circle avatar-gradient';
  element.dataset.peerId = String(peerId ?? '');
  element.style.setProperty('--size', `${size}px`);
  element.textContent = [...String(title || '?').trim()][0]?.toLocaleUpperCase() || '?';
  target.replaceChildren(element);
  return {element, dispose: () => element.remove()};
}

function mountSessionAvatar(target, options) {
  if(!isMiddleware(options.middleware)) {
    const fallback = createFallbackAvatar(target, options.peerId, options.size, options.title);
    fallback.element.dataset.testid = options.testId || '';
    if(options.testId) fallback.element.setAttribute('data-testid', options.testId);
    return fallback;
  }
  const mount = mountVueRegion({
    component: SessionAvatar,
    mode: VueRegionMode.PURE_VAPOR,
    props: {
      middleware: options.middleware,
      peerId: options.peerId,
      size: options.size
    },
    target
  });
  const element = target.firstElementChild;
  if(options.testId) element?.setAttribute('data-testid', options.testId);
  return {element, dispose: () => mount.unmount()};
}

function setDataset(element, previous, next) {
  for(const key of previous) {
    if(!(key in next)) delete element.dataset[key];
  }
  for(const [key, value] of Object.entries(next)) {
    element.dataset[key] = String(value);
  }
  return Object.keys(next);
}

function setClasses(element, previous, next) {
  for(const token of previous) {
    if(!next.includes(token)) element.classList.remove(token);
  }
  for(const token of next) element.classList.add(token);
  return next;
}

function createDialogRecord(props, list, peerId, initialItem, rightActionRows, getResizeObserver) {
  const initialCommunity = props.getCommunity?.(initialItem);
  const dialogElement = initialCommunity ?
    appDialogsManager.addDialogNew({
      peerId,
      container: false,
      autonomous: true,
      rippleEnabled: true,
      avatarSize: 'abitbigger',
      meAsSaved: false,
      fromName: initialCommunity.title,
      noIcons: true,
      wrapOptions: {middleware: props.middleware}
    }) :
    createCommunityDialogElement(appDialogsManager, peerId, {middleware: props.middleware}, {
      avatarSize: props.avatarSize,
      dontSetActive: true
    }, false);
  const {dom} = dialogElement;
  const element = dom.listEl;
  element.dataset.communityPeerDialog = 'true';
  let item = initialItem;
  let itemDatasetKeys = [];
  let itemClassTokens = [];
  let contextMenu;
  let communityMount;
  let overlayMount;
  let accessoryNodes = [];
  let right;
  let rightInteractive = false;

  const syncRightActionWidth = () => {
    if(!right) return;
    element.style.setProperty('--community-peer-dialog-action-width', `${right.getBoundingClientRect().width}px`);
  };
  const observeRightAction = () => {
    if(!right) return;
    rightActionRows.set(right, element);
    getResizeObserver()?.observe(right);
    queueMicrotask(syncRightActionWidth);
  };
  const unobserveRightAction = () => {
    if(!right || !rightActionRows.has(right)) return;
    getResizeObserver()?.unobserve(right);
    rightActionRows.delete(right);
    element.style.removeProperty('--community-peer-dialog-action-width');
  };

  const renderRight = () => {
    unobserveRightAction();
    right?.remove();
    right = document.createElement('span');
    appendContent(right, props.getRight?.(item));
    dialogElement.titleRight.replaceChildren(right);
    rightInteractive = !!props.isRightInteractive?.(item);
    element.classList.toggle(styles.withRightInteractive, rightInteractive);
    if(rightInteractive) {
      right.classList.add(styles.rightInteractive);
      right.dataset.dialogListAction = 'true';
      element.append(right);
      observeRightAction();
    }
  };

  const renderCommunityAvatar = () => {
    communityMount?.dispose?.();
    overlayMount?.dispose?.();
    communityMount = undefined;
    overlayMount = undefined;
    if(!props.getAvatarOverlayPeerId && !props.getCommunity) return;
    const avatar = dom.avatarEl?.node;
    const avatarMedia = document.createElement('div');
    avatarMedia.classList.add('row-media', 'row-media-abitbigger', sharedStyles.avatarMedia);
    if(avatar) {
      avatar.classList.remove('row-media', 'row-media-abitbigger');
      avatar.classList.add(sharedStyles.peerAvatar);
      avatar.replaceWith(avatarMedia);
      avatarMedia.append(avatar);
    }
    else {
      element.append(avatarMedia);
    }
    dialogElement.media = avatarMedia;
    const community = props.getCommunity?.(item);
    const communityHost = document.createElement('span');
    avatarMedia.append(communityHost);
    if(community) {
      if(isMiddleware(props.middleware)) {
        communityMount = mountCommunityAvatar(communityHost, {
          class: sharedStyles.peerAvatar,
          community,
          middleware: props.middleware,
          size: 42,
          title: community.title
        });
      }
      else {
        communityMount = createFallbackAvatar(communityHost, peerId, 42, community.title);
        communityMount.element.classList.add(sharedStyles.peerAvatar);
        communityMount.element.dataset.testid = 'community-avatar';
      }
      avatar?.classList.add('hide');
    }
    const overlayPeerId = props.getAvatarOverlayPeerId?.(item);
    if(overlayPeerId) {
      const overlayHost = document.createElement('span');
      avatarMedia.append(overlayHost);
      overlayMount = mountSessionAvatar(overlayHost, {
        middleware: props.middleware,
        peerId: overlayPeerId,
        size: 18,
        testId: 'avatar-overlay'
      });
      overlayMount.element?.classList.add(sharedStyles.peerAvatarOverlay);
      overlayMount.element?.setAttribute('data-peer-id', String(overlayPeerId));
    }
  };

  const apply = (nextItem) => {
    item = nextItem;
    const community = props.getCommunity?.(item);
    if(initialCommunity || community) {
      dom.titleSpan.replaceChildren();
      appendContent(dom.titleSpan, community?.title || '');
    }
    dom.lastMessageSpan.replaceChildren();
    appendContent(dom.lastMessageSpan, props.getSubtitle ? props.getSubtitle(item) : getCommunityPeerSubtitle(getPeer(peerId)));
    itemDatasetKeys = setDataset(element, itemDatasetKeys, props.getDataset?.(item) || {});
    itemClassTokens = setClasses(element, itemClassTokens, getClassTokens(props.getClass?.(item)));
    accessoryNodes.forEach((node) => node.remove());
    const accessory = props.getTitleAccessory?.(item);
    const accessoryFragment = document.createDocumentFragment();
    appendContent(accessoryFragment, accessory);
    accessoryNodes = [...accessoryFragment.childNodes];
    dom.titleSpan.after(accessoryFragment);
    renderRight();
    renderCommunityAvatar();
    contextMenu?.destroy?.();
    contextMenu = undefined;
    const options = props.getContextMenu?.(item);
    if(options) contextMenu = createContextMenu({...options, listenTo: element});
  };

  const activateFromKeyboard = (event) => {
    const MouseEventConstructor = element.ownerDocument.defaultView?.MouseEvent || MouseEvent;
    element.dispatchEvent(new MouseEventConstructor('click', {
      bubbles: true,
      cancelable: true,
      button: 0,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      shiftKey: event.shiftKey
    }));
  };
  const onKeyDown = (event) => {
    if(event.target !== element || !props.onClick || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    if(event.key === 'Enter' && !event.repeat) activateFromKeyboard(event);
  };
  const onKeyUp = (event) => {
    if(event.target !== element || !props.onClick || event.key !== ' ') return;
    event.preventDefault();
    activateFromKeyboard(event);
  };
  element.addEventListener('keydown', onKeyDown);
  element.addEventListener('keyup', onKeyUp);
  if(props.onClick) {
    element.setAttribute('role', 'button');
    element.tabIndex = 0;
  }
  else {
    element.removeAttribute('role');
    element.removeAttribute('tabindex');
  }
  apply(item);

  return {
    dialogElement,
    getItem: () => item,
    setItem: apply,
    dispose() {
      contextMenu?.destroy?.();
      unobserveRightAction();
      communityMount?.dispose?.();
      overlayMount?.dispose?.();
      element.removeEventListener('keydown', onKeyDown);
      element.removeEventListener('keyup', onKeyUp);
      dialogElement.remove();
    }
  };
}

export default function CommunityPeerDialogList(initialProps = {}) {
  const sourceProps = initialProps;
  let props = initialProps;
  const list = appDialogsManager.createChatList();
  const records = new Map();
  const rightActionRows = new Map();
  let rightResizeObserver;
  let listClassTokens = [];
  let items = props.items || [];
  let disposed = false;

  const getResizeObserver = () => {
    if(!rightResizeObserver && window.ResizeObserver) {
      rightResizeObserver = new window.ResizeObserver((entries) => {
        for(const entry of entries) {
          const element = rightActionRows.get(entry.target);
          element?.style.setProperty('--community-peer-dialog-action-width', `${entry.target.getBoundingClientRect().width}px`);
        }
      });
    }
    return rightResizeObserver;
  };
  const applyProps = (nextProps) => {
    props = {...props, ...nextProps};
    const nextTokens = getClassTokens(props.class);
    for(const token of listClassTokens) {
      if(!nextTokens.includes(token)) list.classList.remove(token);
    }
    for(const token of nextTokens) list.classList.add(token);
    listClassTokens = nextTokens;
    items = typeof props.items === 'function' ? props.items() : (props.items || []);
    const nextPeerIds = [];
    const nextItems = new Map();
    for(const item of items) {
      const peerId = props.getPeerId(item);
      if(!nextItems.has(peerId)) nextPeerIds.push(peerId);
      nextItems.set(peerId, item);
    }
    for(const [peerId, record] of records) {
      if(nextItems.has(peerId)) continue;
      records.delete(peerId);
      record.dispose();
    }
    for(const peerId of nextPeerIds) {
      const item = nextItems.get(peerId);
      let record = records.get(peerId);
      if(record) record.setItem(item);
      else {
        record = createDialogRecord(props, list, peerId, item, rightActionRows, getResizeObserver);
        records.set(peerId, record);
      }
      if(record.dialogElement.dom.listEl.parentElement !== list) list.append(record.dialogElement.dom.listEl);
    }
  };
  const onListClick = (event) => {
    if(event.button !== 0 || !props.onClick || event.target.closest?.('[data-dialog-list-action]')) return;
    const element = event.target.closest?.('[data-community-peer-dialog]');
    if(!element || element.parentElement !== list) return;
    const record = records.get(element.dataset.peerId.toPeerId());
    if(record) props.onClick(record.getItem(), event);
  };
  list.addEventListener('click', onListClick, {capture: true});
  appDialogsManager.setListClickListener({
    list,
    onFound: () => false,
    withContext: props.withDialogContextMenu
  });
  props.listRef?.(list);
  list.update = applyProps;
  list.dispose = () => {
    if(disposed) return;
    disposed = true;
    observerDispose?.();
    list.removeEventListener('click', onListClick, {capture: true});
    records.forEach((record) => record.dispose());
    records.clear();
    rightResizeObserver?.disconnect();
    rightActionRows.clear();
  };
  registerSolidCompatibilityCleanup(list.dispose);
  applyProps(props);
  let observingInitialState = true;
  const observerDispose = observeSolidCompatibility(
    () => sourceProps.items,
    (nextItems) => {
      if(observingInitialState) return;
      applyProps({items: nextItems});
    },
    sourceProps.middleware?.onClean
  );
  observingInitialState = false;
  return list;
}

export function CommunityDialogList(props = {}) {
  const fulls = communitiesStore.getCommunityFulls();
  return CommunityPeerDialogList({
    ...props,
    items: props.communities || [],
    getPeerId: (community) => community.id.toPeerId(true),
    getCommunity: (community) => community,
    getSubtitle: (community) => {
      const full = fulls[community.id.toChatId()];
      return full ? i18n('Community.ChatsCount', [full.linked_peers.length]) : i18n('Community.Title');
    }
  });
}
