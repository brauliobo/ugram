import {i18n} from '@lib/langPack';
import PeerTitle from '@components/peerTitle';
import Icon from '@components/icon';
import formatNumber from '@helpers/number/formatNumber';
import computeLockColor from '@helpers/computeLockColor';
import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import anchorCallback from '@helpers/dom/anchorCallback';
import {createSessionAvatarElement} from '@components/chat/bubbles/sessionAvatarElement';
import showPickUserPopup from '@components/popups/pickUser';
import PopupPremium from '@components/popups/premium';
import showTooltip from '@components/tooltip';
import {appImManager} from '@lib/appImManagerInstance';
import {readSwrThenFetch} from '@helpers/fromLocalThenFetch';
import {channelRecommendationsStore} from '@stores/uiQueries';
import backend, {BACKEND_EVENTS} from '@backend';

function createNotch() {
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  const path = document.createElementNS(namespace, 'path');
  svg.classList.add('similar-channels-notch');
  svg.setAttribute('width', '19');
  svg.setAttribute('height', '7');
  svg.setAttribute('viewBox', '0 0 19 7');
  path.classList.add('similar-channels-notch-path');
  path.setAttribute('fill-rule', 'evenodd');
  path.setAttribute('clip-rule', 'evenodd');
  path.setAttribute('d', 'M19 7C16.8992 7 13.59 3.88897 11.5003 1.67424C10.7648 0.894688 10.397 0.50491 10.0434 0.385149C9.70568 0.270811 9.4225 0.270474 9.08456 0.38401C8.73059 0.50293 8.36133 0.892443 7.62279 1.67147C5.52303 3.88637 2.18302 7 0 7L19 7Z');
  svg.append(path);
  return svg;
}

function createAvatar(peerId, middleware, onImageLoad) {
  const avatar = createSessionAvatarElement({
    className: 'similar-channels-channel-avatar',
    middleware,
    onImageLoad,
    peerId,
    size: 60
  });
  return avatar;
}

async function createPeer({chat, count, defaultLimit, isLast, middleware, premium}) {
  const peerId = chat.id.toPeerId(true);
  const element = document.createElement('div');
  const badge = document.createElement('span');
  const badgeIcon = Icon(isLast ? 'premium_lock' : 'newprivate_filled', 'similar-channels-channel-badge-icon');
  const peer = backend.peers.peekPeer(peerId);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', {alpha: false, willReadFrequently: true});
  canvas.width = canvas.height = 20;
  const avatar = createAvatar(peerId, middleware, (image) => {
    if(image.naturalWidth < 100)
      return;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    badge.style.backgroundImage = `url(${computeLockColor(canvas)})`;
  });
  const botActiveUsers = backend.model.peer.botActiveUsers(peer);
  const hasBadge = !backend.model.peer.isUser(peer) || botActiveUsers !== undefined;
  element.className = ['similar-channels-channel', isLast && 'is-last', !hasBadge && 'no-badge'].filter(Boolean).join(' ');
  if(isLast) {
    const stack = document.createElement('div');
    const middle = document.createElement('div');
    const last = document.createElement('div');
    stack.className = 'similar-channels-channel-avatar-stack';
    avatar.element.classList.add('similar-channels-channel-avatar-stack-first');
    middle.className = 'similar-channels-channel-avatar-stack-middle';
    last.className = 'similar-channels-channel-avatar-stack-last';
    stack.append(avatar.element, middle, last);
    element.append(stack);
  }
  else {
    element.append(avatar.element);
  }
  if(hasBadge) {
    badge.className = 'similar-channels-channel-badge';
    if(isLast) {
      badge.append(`+${count - defaultLimit}`);
      if(!premium)
        badge.append(badgeIcon);
    }
    else {
      badge.append(badgeIcon, formatNumber(botActiveUsers || backend.model.peer.reportedParticipantsCount(peer) || 1, 1));
    }
    element.append(badge);
  }
  if(isLast) {
    const title = i18n('MoreSimilar');
    title.classList.add('similar-channels-channel-name');
    element.append(title);
  }
  else {
    const title = new PeerTitle();
    title.element.classList.add('similar-channels-channel-name');
    element.append(title.element);
    await title.update({peerId});
  }
  await avatar.refresh();
  return {destroy: avatar.destroy, element};
}

export function SimilarPeer(props) {
  const element = document.createElement('div');
  const peer = backend.peers.peekPeer(props.peerId);
  const badge = document.createElement('span');
  const badgeIcon = Icon(props.isLast ? 'premium_lock' : 'newprivate_filled', 'similar-channels-channel-badge-icon');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', {alpha: false, willReadFrequently: true});
  canvas.width = canvas.height = 20;
  const avatar = createSessionAvatarElement({
    className: 'similar-channels-channel-avatar',
    middleware: props.middleware,
    onImageLoad: (image) => {
      if(image.naturalWidth < 100) return;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      badge.style.backgroundImage = `url(${computeLockColor(canvas)})`;
    },
    peerId: props.peerId,
    size: props.avatarSize || 64
  });
  const botActiveUsers = backend.model.peer.botActiveUsers(peer);
  const hasBadge = !backend.model.peer.isUser(peer) || botActiveUsers !== undefined;
  element.className = ['similar-channels-channel', props.isLast && 'is-last', !hasBadge && 'no-badge'].filter(Boolean).join(' ');
  if(props.isLast) {
    const stack = document.createElement('div');
    const middle = document.createElement('div');
    const last = document.createElement('div');
    stack.className = 'similar-channels-channel-avatar-stack';
    avatar.element.classList.add('similar-channels-channel-avatar-stack-first');
    middle.className = 'similar-channels-channel-avatar-stack-middle';
    last.className = 'similar-channels-channel-avatar-stack-last';
    stack.append(avatar.element, middle, last);
    element.append(stack);
  } else {
    element.append(avatar.element);
  }
  if(hasBadge) {
    badge.className = 'similar-channels-channel-badge';
    if(props.isLast) {
      badge.append(`+${props.count - props.defaultLimit}`);
      if(!props.premium) badge.append(badgeIcon);
    } else {
      badge.append(badgeIcon, formatNumber(botActiveUsers || backend.model.peer.reportedParticipantsCount(peer) || 1, 1));
    }
    element.append(badge);
  }
  const promises = [avatar.refresh()];
  if(props.isLast) {
    const title = i18n('MoreSimilar');
    title.classList.add('similar-channels-channel-name');
    element.append(title);
  } else {
    const peerTitle = new PeerTitle();
    peerTitle.element.classList.add('similar-channels-channel-name');
    element.append(peerTitle.element);
    promises.push(peerTitle.update({peerId: props.peerId}));
  }
  props.promises?.push(...promises);
  props.ref?.(element);
  return element;
}

async function openMoreChannels({messagesChats, premium, target, premiumLimit}) {
  if(premium) {
    showPickUserPopup({
      getMoreCustom: async() => ({
        isEnd: true,
        result: messagesChats.chats.map((chat) => chat.id.toPeerId(true))
      }),
      noSearch: true,
      onSelect: async([first]) => {
        appImManager.setInnerPeer(first);
      },
      peerType: ['custom'],
      titleLangKey: 'SimilarChannels'
    });
    return;
  }
  const anchor = anchorCallback(() => {
    close();
    PopupPremium.show();
  });
  anchor.classList.add('primary');
  const {close} = showTooltip({
    container: target.parentElement,
    element: target.querySelector('.similar-channels-channel-avatar-stack, .similar-channels-channel-avatar'),
    icon: 'star',
    textElement: i18n('SimilarChannels.Unlock', [anchor, premiumLimit]),
    vertical: 'top'
  });
}

export function createSimilarChannels(options) {
  const {chatId, middleware} = options;
  const element = document.createElement('div');
  const header = document.createElement('div');
  const closeButton = document.createElement('button');
  const scrollable = document.createElement('div');
  const leadingMargin = document.createElement('div');
  const list = document.createElement('div');
  const trailingMargin = document.createElement('div');
  let generation = 0;
  let notified = false;
  let detachListClick;
  const childDisposers = [];

  element.className = 'similar-channels-container';
  header.className = 'similar-channels-header';
  closeButton.className = 'btn-icon';
  closeButton.type = 'button';
  closeButton.append(Icon('close'));
  closeButton.addEventListener('click', options.onClose);
  header.append(i18n('SimilarChannels'), closeButton);
  scrollable.className = 'scrollable scrollable-x';
  leadingMargin.className = trailingMargin.className = 'similar-channels-list-margin';
  list.className = 'similar-channels-list';
  scrollable.append(leadingMargin, list, trailingMargin);
  element.append(createNotch(), header, scrollable);

  const render = async() => {
    const currentGeneration = ++generation;
    const hidden = backend.session.peekPremiumFeaturesHidden();
    const recommendations = readSwrThenFetch(channelRecommendationsStore, chatId);
    const defaultLimits = backend.session.peekLimits({premium: false});
    const premiumLimits = backend.session.peekLimits({premium: true});
    if(!notified) {
      notified = true;
      options.onAcked?.(recommendations.cached && !(defaultLimits instanceof Promise) && !(premiumLimits instanceof Promise) && !(hidden instanceof Promise));
    }
    const [messagesChats, defaultLimitObj, premiumLimitObj, isPremiumFeaturesHidden] = await Promise.all([
      recommendations.result,
      Promise.resolve(defaultLimits),
      Promise.resolve(premiumLimits),
      Promise.resolve(hidden)
    ]);
    const defaultLimit = defaultLimitObj.similarChannels;
    const premiumLimit = premiumLimitObj.similarChannels;
    if(currentGeneration !== generation || !middleware())
      return;
    if(!messagesChats.chats.length) {
      detachListClick?.();
      detachListClick = undefined;
      list.replaceChildren();
      childDisposers.splice(0).forEach((dispose) => dispose());
      options.onEmpty?.();
      return;
    }
    const count = messagesChats.count ?? messagesChats.chats.length;
    const hasMore = count > defaultLimit && !isPremiumFeaturesHidden;
    const rendered = new Map();
    const nextDisposers = [];
    const nextPeers = await Promise.all(messagesChats.chats.slice(0, defaultLimit).map(async(chat, index) => {
      const isLast = hasMore && index === defaultLimit - 1;
      const peer = await createPeer({chat, count, defaultLimit, isLast, middleware, premium: backend.session.peekPremium()});
      if(currentGeneration !== generation || !middleware()) {
        peer.destroy();
        return;
      }
      nextDisposers.push(peer.destroy);
      rendered.set(peer.element, isLast ? undefined : chat);
      return peer.element;
    }));
    if(currentGeneration !== generation || !middleware()) {
      nextDisposers.forEach((dispose) => dispose());
      return;
    }
    const previousDisposers = childDisposers.splice(0, childDisposers.length, ...nextDisposers);
    detachListClick?.();
    list.replaceChildren(...nextPeers);
    detachListClick = attachClickEvent(list, async(event) => {
      const target = findUpClassName(event.target, 'similar-channels-channel');
      if(!target)
        return;
      cancelEvent(event);
      const chat = rendered.get(target);
      if(chat) {
        appImManager.setInnerPeer({peerId: chat.id.toPeerId(true)});
        return;
      }
      await openMoreChannels({messagesChats, premium: backend.session.peekPremium(), premiumLimit, target});
    });
    previousDisposers.forEach((dispose) => dispose());
    options.onReady?.();
  };
  const onPremiumToggle = () => void render();
  const onWheel = (event) => {
    if(Math.abs(event.deltaY) <= Math.abs(event.deltaX))
      return;
    event.preventDefault();
    scrollable.scrollLeft += event.deltaY;
  };
  const unsubscribePremium = backend.events.on(BACKEND_EVENTS.PREMIUM_TOGGLE, onPremiumToggle);
  scrollable.addEventListener('wheel', onWheel, {passive: false});
  middleware.onClean(() => {
    ++generation;
    detachListClick?.();
    childDisposers.splice(0).forEach((dispose) => dispose());
    unsubscribePremium();
    scrollable.removeEventListener('wheel', onWheel);
  });
  void render();
  return element;
}
