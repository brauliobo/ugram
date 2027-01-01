import {BackendErrorKind} from '@backend/model';
import {mainAlbumMessage} from '@/ui/messages/album';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import {IS_APPLE, IS_MOBILE} from '@environment/userAgent';
import I18n, {i18n} from '@lib/langPack';
import ListenerSetter from '@helpers/listenerSetter';
import PeerTitle from '@components/peerTitle';
import StackedAvatars from '@components/stackedAvatars';
import {ChatReactionsMenu, REACTION_CONTAINER_SIZE} from '@components/chat/reactionsMenu';
import {positionFloatingMenu} from '@helpers/positionMenu';
import {getAppWindow, getOverlayRoot} from '@helpers/appWindow';
import contextMenuController from '@helpers/contextMenuController';
import replaceContent from '@helpers/dom/replaceContent';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import deferredPromise from '@helpers/cancellablePromise';
import PopupElement from '@components/popups';
import Icon from '@components/icon';
import cloneDOMRect from '@helpers/dom/cloneDOMRect';
import PopupPremium from '@components/popups/premium';
import {ChatType} from '@components/chat/chatType';
import {formatFullSentTime} from '@helpers/date';
import createReactionContextMenu from '@components/chat/reactionContextMenu';
import PopupStarReaction from '@components/popups/starReaction';
import backend, {BACKEND_EVENTS} from '@backend';

export function getReactionsMenuPadding(position) {
  const size = 36;
  const margin = 8;
  const totalSize = size + margin;
  let paddingLeft = 56;
  const paddingRight = 40;
  if(IS_TOUCH_SUPPORTED) {
    paddingLeft += 32;
  }
  if(position === 'vertical') {
    return {
      top: paddingLeft,
      left: totalSize
    };
  }
  return {
    top: totalSize,
    right: paddingRight,
    left: paddingLeft
  };
}

export function getReactionsOpenPosition(reactionsMenu, hasMenu) {
  const rect = reactionsMenu.container.getBoundingClientRect();
  const newRect = cloneDOMRect(rect);
  newRect.left -= 21 / 2;
  newRect.top -= 121 / 2;
  if(!hasMenu) {
    newRect.top += 37;
  }
  return newRect;
}

export function appendReactionsMenu({element, reactionsMenu, reactionsMenuPosition}) {
  let isReactionsMenuVisible = false;
  if(reactionsMenu) {
    const className = 'is-visible';
    isReactionsMenuVisible = reactionsMenu.container.classList.contains(className);
    if(isReactionsMenuVisible) {
      reactionsMenu.container.classList.remove(className);
    }
    if(reactionsMenuPosition === 'horizontal') {
      const offsetSize = element.offsetWidth;
      const INNER_CONTAINER_PADDING = 8;
      const visibleLength = (offsetSize - INNER_CONTAINER_PADDING) / REACTION_CONTAINER_SIZE;
      const nextVisiblePart = visibleLength % 1;
      const MIN_NEXT_VISIBLE_PART = 0.65;
      if(nextVisiblePart < MIN_NEXT_VISIBLE_PART) {
        const minSize = (offsetSize + (MIN_NEXT_VISIBLE_PART - nextVisiblePart) * REACTION_CONTAINER_SIZE) | 0;
        element.style.minWidth = minSize + 'px';
      }
    }
    const container = reactionsMenu.widthContainer;
    if(!IS_MOBILE) {
      const i = document.createElement('div');
      i.classList.add('btn-menu-items', 'btn-menu-transition');
      i.append(...Array.from(element.childNodes));
      element.classList.add('has-items-wrapper');
      element.append(container, i);
    } else {
      element.prepend(container);
    }
    container.style.setProperty('--height', container.offsetHeight + 'px');
  }
  return {
    onAfterInit: () => {
      if(isReactionsMenuVisible) {
        reactionsMenu.container.classList.add('is-visible');
      }
    },
    onClose: () => {
      if(reactionsMenu) {
        reactionsMenu.container.classList.remove('is-visible');
      }
    }
  };
}

export async function hydrateViewsButton(ctx, viewsButton) {
  if(!viewsButton) {
    return;
  }
  const middleware = ctx.middleware.get();
  if(!middleware()) {
    return;
  }
  if(ctx.peerId.isUser()) {
    viewsButton.element.prepend(Icon('checks', 'btn-menu-item-icon'));
    const loader = document.createElement('div');
    loader.classList.add('btn-menu-item-loader', 'shimmer');
    viewsButton.textElement.append(loader);
    viewsButton.element.after(document.createElement('hr'));
    const delimiter = viewsButton.element.nextElementSibling;
    backend.messages.getOutboxReadDate(ctx.message.peerId, backend.model.message.id(ctx.message)).then((outboxReadDate) => {
      if(!middleware()) {
        return;
      }
      ctx.canViewReadTime = true;
      loader.replaceWith(formatFullSentTime(outboxReadDate.date, true, false));
    }, (err) => {
      if(!middleware()) {
        return;
      }
      if(backend.model.error.kind(err) !== BackendErrorKind.READ_RECEIPTS_PRIVATE) {
        delimiter.remove();
        viewsButton.element.remove();
        return;
      }
      ctx.canViewReadTime = false;
      const when = i18n('PmReadShowWhen');
      when.classList.add('show-when');
      loader.replaceWith(i18n('Chat.ContextMenu.Read'), ' ', when);
    });
    return;
  }

  const reactions = ctx.message.reactions;
  const recentReactions = backend.model.reaction.recentReactions(reactions);
  const isViewingReactions = !!recentReactions.length;
  const canViewReadParticipants = await backend.messages.canViewReadParticipants(ctx.message);
  if(!middleware()) {
    return;
  }
  const participantsCount = canViewReadParticipants ?
    backend.model.peer.reportedParticipantsCount(await backend.peers.get(ctx.peerId)) :
    undefined;
  if(!middleware()) {
    return;
  }
  const reactedLength = reactions ? reactions.results.reduce((acc, r) => acc + r.count, 0) : undefined;
  viewsButton.element.prepend(Icon(isViewingReactions ? 'reactions' : 'checks', 'btn-menu-item-icon'));
  const i18nElem = new I18n.IntlElement({
    key: isViewingReactions ? (participantsCount === undefined ? 'Chat.Context.ReactedFast' : 'Chat.Context.Reacted') : 'NobodyViewed',
    args: isViewingReactions ? (participantsCount === undefined ? [reactedLength] : [participantsCount, participantsCount]) : undefined,
    element: viewsButton.textElement
  });
  let fakeText;
  if(isViewingReactions) {
    if(participantsCount === undefined) {
      fakeText = i18n('Chat.Context.ReactedFast', [reactedLength]);
    } else {
      fakeText = i18n(recentReactions.length === participantsCount ? 'Chat.Context.ReactedFast' : 'Chat.Context.Reacted', [recentReactions.length, participantsCount]);
    }
  } else {
    fakeText = i18n('Loading');
  }
  fakeText.classList.add('btn-menu-item-text-fake');
  viewsButton.element.append(fakeText);
  const AVATAR_SIZE = 22;
  const MAX_AVATARS = 3;
  const PADDING_PER_AVATAR = 1.125;
  i18nElem.element.style.visibility = 'hidden';
  i18nElem.element.style.paddingRight = isViewingReactions ? PADDING_PER_AVATAR * Math.min(MAX_AVATARS, recentReactions.length) + 'rem' : '1rem';
  backend.messages.getReactionsAndReadParticipants({message: ctx.message}).then((result) => {
    if(!middleware()) {
      return;
    }
    fakeText?.remove();
    const combinedReactions = result.combined;
    const combinedReactedLength = participantsCount === undefined ?
      result.reactionsCount :
      (isViewingReactions ?
        combinedReactions.filter((reaction) => reaction.reaction).length :
        combinedReactions.length);
    let fakeElem;
    if(combinedReactions.length === 1) {
      fakeElem = new PeerTitle({
        peerId: combinedReactions[0].peerId,
        onlyFirstName: true,
        dialog: false
      }).element;
      if(!isViewingReactions || result.readParticipantDates.length <= 1) {
        ctx.viewerPeerId = combinedReactions[0].peerId;
      }
    } else if(isViewingReactions) {
      const isFull = combinedReactedLength === combinedReactions.length || participantsCount === undefined;
      fakeElem = i18n(isFull ? 'Chat.Context.ReactedFast' : 'Chat.Context.Reacted', isFull ? [combinedReactedLength] : [combinedReactedLength, combinedReactions.length]);
    } else if(!combinedReactions.length) {
      i18nElem.element.style.visibility = '';
    } else {
      fakeElem = i18n('MessageSeen', [combinedReactions.length]);
    }
    if(fakeElem) {
      fakeElem.style.paddingRight = PADDING_PER_AVATAR * Math.min(MAX_AVATARS, combinedReactedLength) + 'rem';
      fakeElem.classList.add('btn-menu-item-text-fake');
      viewsButton.element.append(fakeElem);
    }
    if(combinedReactions.length) {
      const avatars = new StackedAvatars({avatarSize: AVATAR_SIZE, middleware});
      avatars.render(isViewingReactions ? recentReactions.map((r) => backend.model.reaction.peerId(r)) : combinedReactions.map((reaction) => reaction.peerId));
      viewsButton.element.append(avatars.container);
      ctx.canOpenReactedList = true;
    }
  });
}

export async function initReactionsMenu(ctx) {
  if(
    !backend.supports('reactions') ||
    ctx.chat.type === ChatType.Logs ||
    !ctx.message ||
    !(backend.model.message.isRegular(ctx.message) || (backend.model.message.isService(ctx.message) && backend.model.message.areReactionsPossible(ctx.message))) ||
    ctx.chat.selection.isSelecting ||
    backend.model.message.isOutgoing(ctx.message) ||
    (backend.model.message.isRegular(ctx.message) && backend.model.message.isScheduled(ctx.message)) ||
    backend.model.message.isClientOnly(ctx.message) ||
    backend.model.message.isEphemeral(ctx.message) ||
    ctx.reactionElement
  ) {
    return {};
  }
  const reactions = ctx.message.reactions;
  const tags = ctx.message.peerId === backend.session.peekMyId() && (!reactions || backend.model.reaction.areReactionsAsTags(reactions));
  const reactionsMessage = backend.model.message.isRegular(ctx.message) ?
    await mainAlbumMessage(ctx.message) :
    ctx.message;
  const reactionsMenuPosition = (IS_APPLE || IS_TOUCH_SUPPORTED || true) ? 'horizontal' : 'vertical';
  const reactionsMenu = ctx.reactionsMenu = new ChatReactionsMenu({
    type: reactionsMenuPosition,
    middleware: ctx.middleware.get(),
    onFinish: async(reaction) => {
      contextMenuController.close();
      reaction = await reaction;
      if(!reaction) {
        return;
      }
      if(backend.model.reaction.isPaid(reaction)) {
        PopupElement.createPopup(PopupStarReaction, reactionsMessage.peerId, backend.model.message.id(reactionsMessage), ctx.chat);
        return;
      }
      if(!backend.session.peekPremium() && tags) {
        PopupPremium.show({feature: 'saved_tags'});
        return;
      }
      ctx.chat.sendReaction({message: reactionsMessage, reaction});
    },
    getOpenPosition: (hasMenu) => getReactionsOpenPosition(reactionsMenu, hasMenu),
    isTags: tags
  });
  await reactionsMenu.init(reactionsMessage);
  return {
    reactionsMenu,
    reactionsMenuPosition,
    menuPadding: getReactionsMenuPadding(reactionsMenuPosition)
  };
}

export async function hydrateEmojisButton(ctx, emojisButton, ensureMenuPadding) {
  if(!emojisButton) {
    return;
  }
  const middleware = ctx.middleware.get();
  if(!middleware()) {
    return;
  }
  emojisButton.element.classList.add('is-multiline');
  emojisButton.element.parentElement.insertBefore(document.createElement('hr'), emojisButton.element);
  const setPadding = () => {
    const padding = ensureMenuPadding();
    padding.bottom = 24;
  };
  const docIds = ctx.reactionElement ?
    [backend.model.media.customEmojiId(ctx.reactionElement.reactionCount.reaction)] :
    ctx.getUniqueCustomEmojisFromMessage();
  const inputsPromise = ctx.emojiInputsPromise = deferredPromise();
  await backend.stickers.getCachedCustomEmojis(docIds).then(async(docs) => {
    if(!middleware()) {
      return;
    }
    const renderPacks = async(resolvedDocs) => {
      if(!middleware()) {
        return;
      }
      const s = new Map();
      resolvedDocs.forEach((doc) => {
        if(!doc || s.has(doc.stickerSetInput.id)) {
          return;
        }
        s.set(doc.stickerSetInput.id, doc.stickerSetInput);
      });
      const inputs = [...s.values()];
      inputsPromise.resolve(inputs);
      if(s.size === 1) {
        return backend.stickers.getStickerSet(inputs[0]).then((set) => {
          if(!middleware()) {
            return;
          }
          const el = i18n(ctx.isTag ? 'Reaction.Tag.From' : (ctx.reactionElement ? 'MessageContainsReactionPack' : 'MessageContainsEmojiPack'), [wrapEmojiText(set.set.title)]);
          replaceContent(emojisButton.textElement, el);
        });
      }
      replaceContent(emojisButton.textElement, i18n('MessageContainsEmojiPacks', [s.size]));
    };
    if(docs.some((doc) => !doc)) {
      setPadding();
      backend.stickers.getCustomEmojisByIds(docIds).then(renderPacks);
    } else {
      return renderPacks(docs);
    }
  });
}

export async function openReactionContextMenu(ctx, reactionElement, reactionsElement) {
  ctx.cleanup();
  const middleware = ctx.middleware.get();
  const reactionListenerSetter = new ListenerSetter();
  const context = reactionsElement.getContext();
  const appDocument = getAppWindow().document;
  let pending = true;
  const cancelPending = () => {
    if(pending && middleware()) {
      ctx.middleware.clean();
    }
  };
  const removePendingListeners = () => {
    appDocument.removeEventListener('pointerdown', cancelPending, true);
    appDocument.removeEventListener('keydown', cancelPending, true);
  };
  appDocument.addEventListener('pointerdown', cancelPending, {capture: true, once: true});
  appDocument.addEventListener('keydown', cancelPending, {capture: true, once: true});
  middleware.onClean(removePendingListeners);
  reactionListenerSetter.own(backend.events.on(BACKEND_EVENTS.HISTORY_DELETE, ({peerId, msgs}) => {
    if(peerId !== context.peerId || !msgs.has(context.mid)) {
      return;
    }
    if(pending) {
      ctx.middleware.clean();
    } else {
      contextMenuController.close();
    }
  }));
  let result;
  try {
    result = await createReactionContextMenu({
      chat: ctx.chat,
      reactionElement,
      reactionsElement,
      middleware,
      listenerSetter: reactionListenerSetter
    });
  } catch(err) {
    reactionListenerSetter.removeAll();
    if(middleware()) {
      ctx.middleware.clean();
    }
    return;
  } finally {
    pending = false;
    removePendingListeners();
  }
  if(!middleware() || !result || contextMenuController.isOpened()) {
    result?.destroy();
    reactionListenerSetter.removeAll();
    return;
  }
  const {element, destroy} = result;
  ctx.element = element;
  element.id = 'reaction-contextmenu';
  getOverlayRoot().append(element);
  const bubble = reactionElement.closest('.bubble');
  const alignment = bubble?.classList.contains('is-in') ? 'start' : 'end';
  positionFloatingMenu(reactionElement.getBoundingClientRect(), element, `top-${alignment}`, [0, 8]);
  contextMenuController.openBtnMenu(element, () => {
    ctx.element = undefined;
    reactionListenerSetter.removeAll();
    ctx.middleware.clean();
    setTimeout(destroy, 300);
  }, reactionElement);
}
