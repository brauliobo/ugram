import appDialogsManager from '@lib/appDialogsManager';
import {i18n} from '@lib/langPack';
import cancelEvent from '@helpers/dom/cancelEvent';
import {simulateClickEvent} from '@helpers/dom/clickEvent';
import filterAsync from '@helpers/array/filterAsync';
import getChatMembersString from '@components/wrappers/getChatMembersString';
import getUserStatusString from '@components/wrappers/getUserStatusString';
import emptyPlaceholder from '@components/emptyPlaceholder';
import {getMiddleware} from '@helpers/middleware';
import Icon from '@components/icon';
import wrapEmojiText from '@richTextProcessor/wrapEmojiText';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import formatNumber from '@helpers/number/formatNumber';
import namedPromises from '@helpers/namedPromises';
import {avatarNew} from '@components/avatarNew';
import backend from '@backend';
import {ContactRequirementKind, SEND_CHAT_RIGHTS} from '@backend/model';

export function processEmptySearchPlaceholder(selector) {
  const length = selector.list.childElementCount;
  if(!length) {
    if(!selector.emptySearchPlaceholderMiddlewareHelper) {
      selector.emptySearchPlaceholderMiddlewareHelper = getMiddleware();
      const middleware = selector.emptySearchPlaceholderMiddlewareHelper.get();
      const state = {query: selector.query, hide: false};
      const update = () => {
        const description = state.query.trim() ?
          i18n('RequestJoin.List.SearchEmpty', [wrapEmojiText(state.query)]) :
          i18n('Search.EmptyQuery');
        selector.emptySearchPlaceholder?.querySelector('.selector-empty-placeholder-description')?.replaceChildren(description);
        selector.emptySearchPlaceholder?.classList.toggle('hide', state.hide);
        selector.section.container.classList.toggle('is-visible', state.hide);
      };
      selector.emptySearchPlaceholderQuerySetter = (query) => {
        state.query = query;
        update();
      };
      selector.emptySearchPlaceholderHideSetter = (hide) => {
        state.hide = !!hide;
        update();
      };
      emptyPlaceholder({
        middleware,
        title: () => i18n('SearchEmptyViewTitle'),
        description: () => state.query.trim() ?
          i18n('RequestJoin.List.SearchEmpty', [wrapEmojiText(state.query)]) :
          i18n('Search.EmptyQuery'),
        hide: () => state.hide
      }).then((container) => {
        if(!middleware()) {
          return;
        }
        selector.emptySearchPlaceholder = container;
        selector.heightContainer.append(container);
        update();
      });
      return;
    }
    selector.dialogsPlaceholder?.detach(length);
    selector.emptySearchPlaceholderHideSetter(false);
    selector.emptySearchPlaceholderQuerySetter(selector.query);
  } else {
    selector.dialogsPlaceholder?.detach(length);
    selector.emptySearchPlaceholderHideSetter?.(true);
    selector.emptySearchPlaceholderQuerySetter?.(selector.query);
  }
}

export function decorateContactRequirements(selector, peerIds) {
  if(!selector.chatRightsActions?.some((action) => SEND_CHAT_RIGHTS.has(action))) {
    return;
  }
  Promise.all(peerIds.map(async(peerId) => {
    const userId = peerId.toUserId();
    const {requirement, starsAmount, canManageDirectMessages} = await namedPromises({
      requirement: backend.supports('payments.stars') ? backend.payments.getContactRequirement(userId) : undefined,
      starsAmount: backend.supports('payments.stars') ? backend.payments.getPeerStarsAmount({peerId}) : undefined,
      canManageDirectMessages: backend.supports('monoforums') && peerId.isAnyChat() && backend.peers.canManageDirectMessages(peerId)
    });
    return {peerId, userId, requirement, requiredStars: starsAmount, canManageDirectMessages};
  })).then((result) => {
    for(const {peerId, requirement, requiredStars, canManageDirectMessages} of result) {
      selector.starsAmountByPeer.set(peerId.toPeerId(false), +requiredStars || 0);
      const element = selector.getElementByKey(peerId.toPeerId(false));
      if(!element) {
        continue;
      }
      if(backend.model.privacy.contactRequirementKind(requirement) === ContactRequirementKind.PREMIUM) {
        const lock = Icon('premium_lock', 'selector-premium-lock');
        element.append(lock);
        element.classList.add('is-premium-locked');
      } else if(+requiredStars && !canManageDirectMessages) {
        const starsAmount = formatNumber(+requiredStars, 1);
        const starsBadge = document.createElement('span');
        starsBadge.classList.add('stars-badge-base', 'dialog-stars-badge');
        const starsBadgeStars = document.createElement('span');
        starsBadgeStars.append(starsAmount + '');
        starsBadge.append(Icon('star', 'stars-badge-base__icon'), starsBadgeStars);
        element.append(starsBadge);
      }
    }
    selector.onStarsAmountUpdate?.();
  });
}

export async function renderSelectPeersResults(selector, peerIds, append) {
  if(!selector.peerType.includes('dialogs') && selector.loadedWhat.contacts) {
    peerIds = await filterAsync(peerIds, async(peerId) => {
      const peer = await backend.peers.get(peerId);
      return backend.model.peer.isRegularUser(peer) &&
        !backend.model.peer.isContact(peer) &&
        !backend.model.peer.isSelf(peer);
    });
  }
  const promises = peerIds.map(async(key) => {
    const dialogElement = appDialogsManager.addDialogNew(Object.assign({
      peerId: selector.getPeerIdFromKey?.(key) ?? key,
      container: selector.list,
      rippleEnabled: selector.rippleEnabled,
      avatarSize: selector.avatarSize,
      meAsSaved: selector.meAsSaved,
      append,
      wrapOptions: {
        middleware: selector.middlewareHelperLoader.get()
      },
      withStories: selector.withStories
    }, selector.additionalDialogParams?.(key) || {}));
    if(selector.getPeerIdFromKey) {
      dialogElement.container.dataset.peerId = key;
    }
    dialogElement.container.dialogElement = dialogElement;
    const {dom} = dialogElement;
    if(selector.multiSelect !== 'disabled') {
      const selected = selector.selected.has(key);
      const checkbox = selector.checkbox(selected);
      if(selector.checkboxSide === 'right') {
        dom.containerEl.append(checkbox);
      } else {
        dom.containerEl.prepend(checkbox);
      }
    }
    let subtitleEl;
    if(selector.getSubtitleForElement) {
      subtitleEl = await selector.getSubtitleForElement(key);
    }
    if(!subtitleEl) {
      subtitleEl = await selector.wrapSubtitle(key);
    }
    dom.lastMessageSpan.append(subtitleEl);
    if(selector.processElementAfter) {
      await selector.processElementAfter(key, dialogElement);
    }
  });
  return Promise.all(promises);
}

export async function renderSelectPeersGridResults(selector, peerIds) {
  const middleware = selector.middlewareHelperLoader.get();
  await Promise.all(peerIds.map(async(key) => {
    const peerId = selector.getPeerIdFromKey?.(key) ?? key;
    const card = document.createElement('div');
    card.classList.add('row', 'selector-recipient-grid-card');
    card.dataset.peerId = key;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-pressed', String(selector.selected.has(key)));
    card.tabIndex = 0;
    selector.listenerSetter.add(card)('keydown', (event) => {
      if(event.repeat || (event.key !== 'Enter' && event.key !== ' ')) {
        return;
      }
      cancelEvent(event);
      simulateClickEvent(card);
    });
    selector.list.append(card);
    const avatarContainer = document.createElement('div');
    avatarContainer.classList.add('selector-recipient-grid-avatar-container');
    const avatar = avatarNew({
      peerId,
      size: 72,
      isDialog: selector.meAsSaved,
      wrapOptions: {middleware},
      middleware
    });
    avatar.node.classList.add('selector-recipient-grid-avatar');
    avatarContainer.append(avatar.node);
    if(selector.multiSelect !== 'disabled') {
      const checkbox = selector.checkbox(selector.selected.has(key));
      checkbox.classList.add('selector-recipient-grid-selection');
      checkbox.setAttribute('aria-hidden', 'true');
      avatarContainer.append(checkbox);
    }
    card.append(avatarContainer);
    const title = await wrapPeerTitle({peerId, dialog: true});
    title.classList.add('selector-recipient-grid-title');
    card.append(title);
    card.setAttribute('aria-label', title.textContent);
    await avatar.readyThumbPromise;
  }));
}

export async function wrapSelectPeerSubtitle(selector, peerId) {
  if(peerId.isAnyChat()) {
    return getChatMembersString(peerId.toChatId());
  }
  if(peerId === backend.session.peekMyId()) {
    return i18n(selector.selfPresence);
  }
  return getUserStatusString(await backend.peers.get(peerId));
}
