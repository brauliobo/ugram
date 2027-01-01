import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import ButtonMenu from '@components/buttonMenu';
import {toastNew} from '@components/toast';
import findUpClassName from '@helpers/dom/findUpClassName';
import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import isSelectionEmpty from '@helpers/dom/isSelectionEmpty';
import ListenerSetter from '@helpers/listenerSetter';
import {getMiddleware} from '@helpers/middleware';
import PopupReactedList from '@components/popups/reactedList';
import positionMenu from '@helpers/positionMenu';
import {getAppWindow, getOverlayRoot} from '@helpers/appWindow';
import contextMenuController from '@helpers/contextMenuController';
import {attachContextMenuListener} from '@helpers/dom/attachContextMenuListener';
import filterAsync from '@helpers/array/filterAsync';
import PopupElement from '@components/popups';
import PopupPremium from '@components/popups/premium';
import {ChatType} from '@components/chat/chatType';
import getRichSelection from '@helpers/dom/getRichSelection';
import PopupStarReaction from '@components/popups/starReaction';
import '@components/chat/contextMenu/contextMenu.scss';
import {
  canCopyMessageMedia,
  canDownloadMessage,
  downloadMessageMedia,
  getMessageLanguage,
  getPollTextWithEntities,
  getPollVoteRestrictionsText,
  getSelectedMessagesText,
  getSponsoredMessageButtons,
  getUrlToMessage
} from '@components/chat/contextMenu/helpers';
import {
  createShareToSubmenu,
  createUgramSubmenu,
  onCopyMessageShotClick,
  onSaveMessageShotClick,
  onShareToBridgeTargetClick,
  onUgramHistoryClick
} from '@components/chat/contextMenu/ugramActions';
import {
  canViewMessageStatistics,
  canViewPollStatistics,
  createChecklistItemSubmenu,
  createPollAnswerSubmenu,
  createTranscriptionRatingSubmenu,
  handleRepay,
  onAddTaskClick,
  onClearSelectionClick,
  onCopyAnchorLinkClick,
  onCopyClick,
  onCopyLinkClick,
  onCopyMediaClick,
  onDeleteClick,
  onEditClick,
  onEditFactCheckClick,
  onEditMediaClick,
  onFaveStickerClick,
  onForwardClick,
  onMessageAuthorClick,
  onPinClick,
  onPollStatisticsClick,
  onQuoteClick,
  onReplyClick,
  onReplyToPollOptionClick,
  onRetractVote,
  onSelectClick,
  onSendScheduledClick,
  onStatisticsClick,
  onStopPoll,
  onUnpinClick,
  rateTranscription
} from '@components/chat/contextMenu/messageHandlers';
import {
  buildAvatarButtons,
  buildLogButtons,
  buildMessageButtons,
  buildTagButtons
} from '@components/chat/contextMenu/buttons';
import {
  appendReactionsMenu,
  getReactionsMenuPadding,
  getReactionsOpenPosition,
  hydrateEmojisButton,
  hydrateViewsButton,
  initReactionsMenu,
  openReactionContextMenu
} from '@components/chat/contextMenu/reactionsAndSeen';
import backend, {BACKEND_EVENTS} from '@backend';
import {MediaKind} from '@backend/model';

export {getSponsoredMessageButtons};

export default class ChatContextMenu {
  constructor(chat) {
    this.chat = chat;
    this.onContextMenu = (e) => {
      if(this.chat.type === ChatType.Static) {
        return;
      }
      let bubble, contentWrapper, avatar;
      try {
        contentWrapper = findUpClassName(e.target, 'bubble-content-wrapper');
        bubble = contentWrapper ? contentWrapper.parentElement : findUpClassName(e.target, 'bubble');
        avatar = findUpClassName(e.target, 'bubbles-group-avatar') || undefined;
      } catch(_err) {}

      if((!bubble || bubble.classList.contains('bubble-first')) && !avatar) {
        return;
      }
      let element = this.element;
      if(!('touches' in e) && 'preventDefault' in e) {
        e.preventDefault();
      }
      if(element && element.classList.contains('active')) {
        return false;
      }
      if(!('touches' in e) && 'cancelBubble' in e) {
        e.cancelBubble = true;
      }
      let mid = avatar ? 0 : +bubble.dataset.mid;
      if(!mid && mid !== 0) {
        return;
      }
      if(avatar && !avatar.dataset.peerId) {
        toastNew({langPackKey: 'HidAccount'});
        return;
      }
      const paidReactionElement = e.target.closest('.reaction.is-paid');
      if(paidReactionElement) {
        PopupElement.createPopup(PopupStarReaction, bubble.dataset.peerId.toPeerId(), mid, this.chat);
        return;
      }
      const reactionElement = e.target.closest('reaction-element');
      const tagReactionElement = reactionElement?.classList.contains('reaction-tag') ? reactionElement : undefined;
      if(
        reactionElement &&
        !tagReactionElement &&
        !this.chat.selection.isSelecting &&
        !findUpClassName(e.target, 'tooltip')
      ) {
        const reactionsElement = reactionElement.parentElement;
        if(reactionsElement?.getContext) {
          const context = reactionsElement.getContext();
          const reaction = reactionElement.reactionCount.reaction;
          const canOpenReactionMenu = backend.model.reaction.isCustomEmoji(reaction) ||
            backend.model.reaction.canSeeList(context.reactions) ||
            context.peerId.isUser();
          if(canOpenReactionMenu) {
            void this.openReactionContextMenu(reactionElement, reactionsElement);
            return;
          }
        }
      }
      let checklistItemId;
      const checklistItemElement = e.target.closest('[data-checklist-item-id]');
      if(checklistItemElement) {
        checklistItemId = +checklistItemElement.dataset.checklistItemId;
      }
      let pollOptionIdx;
      const pollOptionElement = e.target.closest('[data-poll-option-idx]');
      if(pollOptionElement) {
        pollOptionIdx = +pollOptionElement.dataset.pollOptionIdx;
      }

      const prepareForMessage = async() => {
        const isSponsored = this.isSponsored = mid < 0;
        this.isSelectable = this.chat.selection.canSelectBubble(bubble);
        this.messagePeerId = bubble ? bubble.dataset.peerId.toPeerId() : undefined;
        this.peerId = this.messagePeerId ?? this.chat.peerId;
        this.target = e.target;
        this.isTextSelected = !isSelectionEmpty();
        this.isAnchorTarget = this.target.tagName === 'A' && (
          this.target.target === '_blank' ||
          this.target.classList.contains('anchor-url')
        );
        this.isEmailTarget = this.isAnchorTarget && this.target.href.startsWith('mailto:');
        this.isUsernameTarget = this.target.tagName === 'A' && this.target.classList.contains('mention');
        this.isTag = !!tagReactionElement;
        this.reactionElement = tagReactionElement;
        if(this.isTag && !backend.session.peekPremium()) {
          PopupPremium.show({feature: 'saved_tags'});
          return;
        }
        if(this.isTextSelected) {
          const range = getAppWindow().getSelection().getRangeAt(0);
          this.isTextFromMultipleMessagesSelected = findUpClassName(range.startContainer.parentElement, 'spoilers-container') !==
            findUpClassName(range.endContainer.parentElement, 'spoilers-container');
        } else {
          this.isTextFromMultipleMessagesSelected = false;
        }
        this.sponsoredMessage = isSponsored ? bubble.message.sponsoredMessage : undefined;
        const mids = avatar ? [] : await this.chat.getMidsByMid(this.messagePeerId, mid);
        if(this.chat.selection.isSelecting && !contentWrapper && mid) {
          if(isSponsored) {
            return;
          }
          if(mids.length > 1) {
            const selectedMid = this.chat.selection.isMidSelected(this.messagePeerId, mid) ?
              mid :
              mids.find((candidateMid) => this.chat.selection.isMidSelected(this.messagePeerId, candidateMid));
            if(selectedMid) {
              mid = selectedMid;
            }
          }
        }
        this.isOverBubble = !!contentWrapper;
        this.avatarPeerId = avatar && avatar.dataset.peerId.toPeerId();
        const groupedItem = findUpClassName(this.target, 'grouped-item');
        this.isTargetAGroupedItem = !!groupedItem;
        this.mid = groupedItem ? +groupedItem.dataset.mid : mid;
        this.isLegacy = this.messagePeerId && this.messagePeerId !== this.peerId;
        this.isSelected = this.chat.selection.isMidSelected(this.messagePeerId, this.mid);
        const liveMessage = avatar ? undefined : (bubble.message || this.chat.getMessageByPeer(this.messagePeerId, this.mid));
        this.isDeletedPreserved = !avatar && (bubble.classList.contains('is-ugram-deleted') || !liveMessage);
        this.message = avatar ? undefined : (liveMessage || bubble._ugramContext?.message || bubble._ugramMessage);
        const groupedId = backend.model.message.groupedId(this.message);
        this.groupedMessages = groupedId ?
          (await backend.messages.getMessagesByGroupedId(groupedId)) || bubble._ugramGroupedMessages :
          undefined;
        if(!groupedItem && this.groupedMessages?.length) {
          this.message = backend.model.message.mainGrouped(this.groupedMessages);
        }
        this.mainMessage = this.groupedMessages?.length ? backend.model.message.mainGrouped(this.groupedMessages) : this.message;
        this.selectedMessages = this.chat.selection.isSelecting && !avatar ?
          await this.chat.selection.getSelectedMessages() :
          undefined;
        this.noForwards = this.message && !isSponsored && (
          !backend.supports('messages.forward') || this.isDeletedPreserved || !(
            await Promise.all((this.selectedMessages || [this.message]).map((message) => backend.messages.canForward(message)))
          ).every(Boolean)
        );
        this.viewerPeerId = undefined;
        this.canOpenReactedList = undefined;
        this.linkToMessage = await this.getUrlToMessage();
        this.selectedMessagesText = await this.getSelectedMessagesText();
        this.messageLanguage = await this.getMessageLanguage();
        this.bubble = findUpClassName(e.target, 'bubble');
        if(checklistItemId) {
          const media = this.message.media;
          this.checklistItem = {
            item: media.todo.list.find((item) => item.id === checklistItemId),
            completion: media.completions?.find((completion) => completion.id === checklistItemId)
          };
        } else {
          this.checklistItem = undefined;
        }
        if(pollOptionIdx !== undefined) {
          const media = this.message.media;
          const answer = media?.poll?.answers?.[pollOptionIdx];
          this.pollAnswer = backend.model.poll.isPollAnswer(answer) ? {idx: pollOptionIdx, value: answer} : undefined;
        } else {
          this.pollAnswer = undefined;
        }
      };

      const prepareForLog = async() => {
        const log = this.chat.bubbles.logsByBubble.get(bubble);
        try {
          const entry = await this.chat.bubbles.resolveAdminLog({
            log,
            noJsx: true
          });
          this.selectedMessagesText = await entry.getCopyText();
          this.messageFromLog = entry.type === 'default' ? entry.message : undefined;
        } catch(_err) {}
      };

      const openMenu = async() => {
        if(this.chat.type === ChatType.Logs) {
          await prepareForLog();
        } else {
          await prepareForMessage();
        }
        const initResult = await this.init();
        if(!initResult) {
          return;
        }
        element = initResult.element;
        const {cleanup, destroy, menuPadding, reactionsMenu, reactionsMenuPosition} = initResult;
        const reactionsCallbacks = reactionsMenu && ChatContextMenu.appendReactionsMenu({element, reactionsMenu, reactionsMenuPosition});
        const side = !bubble || bubble.classList.contains('is-in') ? 'left' : 'right';
        positionMenu(e.touches ? e.touches[0] : e, element, side, menuPadding);
        const cleanupHighlight = this.highlightPollAnswer();
        contextMenuController.openBtnMenu(element, () => {
          reactionsCallbacks?.onClose();
          cleanupHighlight?.();
          this.mid = 0;
          this.peerId = undefined;
          this.target = null;
          this.viewerPeerId = undefined;
          this.canOpenReactedList = undefined;
          cleanup();
          setTimeout(() => {
            destroy();
          }, 300);
        });
        reactionsCallbacks?.onAfterInit();
      };
      openMenu();
    };

    this.createChecklistItemSubmenu = (args) => createChecklistItemSubmenu(this, args);
    this.createPollAnswerSubmenu = (args) => createPollAnswerSubmenu(this, args);
    this.createTranscriptionRatingSubmenu = (args) => createTranscriptionRatingSubmenu(this, args);
    this.createShareToSubmenu = (args) => createShareToSubmenu(this, args);
    this.createUgramSubmenu = (args) => createUgramSubmenu(this, args);
    this.rateTranscription = (good) => rateTranscription(this, good);
    this.onSendScheduledClick = () => onSendScheduledClick(this);
    this.onReplyClick = () => onReplyClick(this);
    this.onReplyToPollOptionClick = (pollAnswer) => onReplyToPollOptionClick(this, pollAnswer);
    this.onFaveStickerClick = (unfave) => onFaveStickerClick(this, unfave);
    this.onEditClick = () => onEditClick(this);
    this.onEditMediaClick = () => onEditMediaClick(this);
    this.onEditFactCheckClick = () => onEditFactCheckClick(this);
    this.onCopyClick = () => onCopyClick(this);
    this.onCopyMediaClick = () => onCopyMediaClick(this);
    this.onCopyAnchorLinkClick = () => onCopyAnchorLinkClick(this);
    this.onCopyLinkClick = () => onCopyLinkClick(this);
    this.onMessageAuthorClick = () => onMessageAuthorClick(this);
    this.onPinClick = () => onPinClick(this);
    this.onUnpinClick = () => onUnpinClick(this);
    this.onRetractVote = () => onRetractVote(this);
    this.onStopPoll = () => onStopPoll(this);
    this.onAddTaskClick = () => onAddTaskClick(this);
    this.onForwardClick = () => onForwardClick(this);
    this.onUgramHistoryClick = () => onUgramHistoryClick(this);
    this.onCopyMessageShotClick = () => onCopyMessageShotClick(this);
    this.onSaveMessageShotClick = () => onSaveMessageShotClick(this);
    this.onShareToBridgeTargetClick = (target) => onShareToBridgeTargetClick(this, target);
    this.onSelectClick = () => onSelectClick(this);
    this.onClearSelectionClick = () => onClearSelectionClick(this);
    this.onDeleteClick = () => onDeleteClick(this);
    this.onQuoteClick = () => onQuoteClick(this);
    this.onStatisticsClick = () => onStatisticsClick(this);
    this.canViewMessageStatistics = () => canViewMessageStatistics(this);
    this.getPollVoteRestrictionsText = () => getPollVoteRestrictionsText(this);
    this.canViewPollStatistics = () => canViewPollStatistics(this);
    this.onPollStatisticsClick = () => onPollStatisticsClick(this);
    this.onViewsClick = () => {
      if(this.canOpenReactedList) {
        PopupElement.createPopup(PopupReactedList, this.message);
      } else {
        return false;
      }
    };
    this.onTranslateClick = async() => {
      const peerId = this.peerId;
      const message = this.message;
      const messageLanguage = this.messageLanguage;
      const isTextSelected = this.isTextSelected;
      if(!this.chat.peerTranslation.canTranslate(true)) {
        PopupPremium.show({feature: 'translations'});
        return;
      }
      let textWithEntities;
      if(isTextSelected) {
        const {text, entities} = this.getQuotedText();
        textWithEntities = backend.model.input.textWithEntities(text, entities);
      }
      if(backend.model.message.isRegular(message) && backend.model.media.kind(message.media) === MediaKind.POLL) {
        textWithEntities = await this.getPollTextWithEntities(message);
      }
      const {openTranslatePopup} = await import('@components/popups/translate');
      openTranslatePopup({
        peerId: textWithEntities ? peerId : message.peerId,
        textWithEntities,
        message: textWithEntities ? undefined : message,
        detectedLanguage: messageLanguage
      });
    };

    this.listenerSetter = new ListenerSetter();
    this.attachListenerSetter = new ListenerSetter();
    this.middleware = getMiddleware();
  }

  attachTo(element) {
    this.attachListenerSetter.removeAll();
    if(IS_TOUCH_SUPPORTED) {
      attachContextMenuListener({
        element,
        callback: (e) => {
          if(!this.chat.selection.isSelecting && e.target.closest('reaction-element')) {
            this.onContextMenu(e);
            const options = {
              capture: true,
              once: true
            };
            const listenerSetter = this.attachListenerSetter;
            function onTouchEnd(ev) {
              listenerSetter.removeManual(element, 'touchcancel', onTouchCancel, options);
              cancelEvent(ev);
            }
            function onTouchCancel() {
              listenerSetter.removeManual(element, 'touchend', onTouchEnd, options);
            }
            listenerSetter.add(element)('touchend', onTouchEnd, options);
            listenerSetter.add(element)('touchcancel', onTouchCancel, options);
          }
        },
        listenerSetter: this.attachListenerSetter,
        listenerOptions: {capture: true}
      });
      attachClickEvent(element, (e) => {
        if(this.chat.selection.isSelecting) {
          return;
        }
        this.chat.log('touchend', e);
        const badSelectors = [
          '.name',
          '.peer-title',
          '.reply',
          '.document',
          'audio-element',
          'a',
          '.bubble-beside-button',
          'replies-element',
          '[data-saved-from]:not(.bubble)',
          'poll-element',
          '.attachment',
          '.reply-markup-button',
          '.bubble-view-button',
          '.webpage',
          '.bubbles-group-avatar',
          '.bubble-service-button'
        ];
        const good = !e.target.closest(badSelectors.join(', '));
        if(good) {
          cancelEvent(e);
          this.onContextMenu(e);
        }
      }, {listenerSetter: this.attachListenerSetter});
    } else {
      attachContextMenuListener({
        element,
        callback: this.onContextMenu,
        listenerSetter: this.attachListenerSetter
      });
    }

    this.attachListenerSetter.own(backend.events.on(BACKEND_EVENTS.HISTORY_DELETE, ({peerId, msgs}) => {
      if(peerId !== this.chat.peerId) {
        return;
      }
      if(this.mid && msgs.has(this.mid)) {
        contextMenuController.close();
        return;
      }
      if(this.chat.selection.isSelecting && this.selectedMessages) {
        const hasDeletedSelectedMessage = this.selectedMessages.some((message) => msgs.has(message.mid));
        if(hasDeletedSelectedMessage) {
          contextMenuController.close();
          return;
        }
      }
      if(this.groupedMessages) {
        const hasDeletedGroupedMessage = this.groupedMessages.some((message) => msgs.has(message.mid));
        if(hasDeletedGroupedMessage) {
          contextMenuController.close();
        }
      }
    }));
    this.attachListenerSetter.own(backend.events.on(BACKEND_EVENTS.EPHEMERAL_HISTORY_DELETE, ({peerId, msgs}) => {
      if(peerId !== this.chat.peerId) {
        return;
      }
      if(this.mid && msgs.has(this.mid)) {
        contextMenuController.close();
        return;
      }
      if(this.groupedMessages?.some((message) => msgs.has(message.mid))) {
        contextMenuController.close();
      }
    }));
  }

  openReactionContextMenu(reactionElement, reactionsElement) {
    return openReactionContextMenu(this, reactionElement, reactionsElement);
  }

  highlightPollAnswer() {
    if(!this.pollAnswer || !this.bubble) {
      return;
    }
    const bubbleContext = this.chat.bubbles.contexts.get(this.bubble);
    if(!bubbleContext?.pollMessageContentControls) {
      return;
    }
    bubbleContext.pollMessageContentControls.highlightAnswer?.(this.pollAnswer.idx);
    return () => {
      bubbleContext.pollMessageContentControls.highlightAnswer?.(null);
    };
  }

  cleanup() {
    this.listenerSetter.removeAll();
    this.reactionsMenu && this.reactionsMenu.cleanup();
    this.middleware.clean();
  }

  destroy() {
    this.cleanup();
    this.attachListenerSetter.removeAll();
  }

  filterButtons(buttons) {
    return filterAsync(buttons, async(button) => {
      let good;
      if((this.isSponsored && !button.isSponsored) || (!this.isSponsored && button.isSponsored)) {
        return false;
      }
      if(this.chat.selection.isSelecting && !button.withSelection) {
        good = false;
      } else {
        good = await button.verify();
      }
      return !!good;
    });
  }

  setButtons() {
    if(this.chat.type === ChatType.Logs) {
      this.buttons = buildLogButtons(this);
      return;
    }
    if(this.isTag) {
      this.buttons = buildTagButtons(this);
      return;
    }
    if(this.avatarPeerId !== undefined) {
      this.buttons = buildAvatarButtons(this);
      return;
    }
    this.buttons = buildMessageButtons(this);
  }

  static canDownload(message, withTarget, noForwards, container) {
    return canDownloadMessage(message, withTarget, noForwards, container);
  }

  static canCopyMedia(message, withTarget, noForwards, container) {
    return canCopyMessageMedia(message, withTarget, noForwards, container);
  }

  static onDownloadClick(messages, noForwards, container) {
    return downloadMessageMedia(messages, noForwards, container);
  }

  static getReactionsMenuPadding(position) {
    return getReactionsMenuPadding(position);
  }

  static getReactionsOpenPosition(reactionsMenu, hasMenu) {
    return getReactionsOpenPosition(reactionsMenu, hasMenu);
  }

  static appendReactionsMenu(args) {
    return appendReactionsMenu(args);
  }

  getMessageWithText() {
    return (this.groupedMessages && backend.model.message.groupedText(this.groupedMessages)) || this.message;
  }

  getUniqueCustomEmojisFromMessage() {
    return backend.model.message.uniqueCustomEmojis(this.getMessageWithText());
  }

  async init() {
    this.cleanup();
    this.setButtons();
    const buttons = this.buttons;
    const filteredButtons = await this.filterButtons(buttons);
    if(!filteredButtons.length) {
      return;
    }
    const element = this.element = await ButtonMenu({
      buttons: filteredButtons,
      listenerSetter: this.listenerSetter
    });
    element.id = 'bubble-contextmenu';
    element.classList.add('contextmenu', 'chat-contextmenu');

    const viewsButton = filteredButtons.find((button) => button.localName === 'views');
    await hydrateViewsButton(this, viewsButton);

    const reactionsInit = await initReactionsMenu(this);
    let menuPadding = reactionsInit.menuPadding;
    const {reactionsMenu, reactionsMenuPosition} = reactionsInit;

    const emojisButton = filteredButtons.find((button) => button.localName === 'emojis');
    await hydrateEmojisButton(this, emojisButton, () => (menuPadding ??= {}));

    getOverlayRoot().append(element);
    buttons.forEach((button) => button.onOpen?.());
    return {
      element,
      cleanup: () => {
        this.cleanup();
        reactionsMenu && reactionsMenu.cleanup();
      },
      destroy: () => {
        element.remove();
        buttons.forEach((button) => button.onClose?.());
        reactionsMenu && reactionsMenu.widthContainer.remove();
      },
      menuPadding,
      reactionsMenu,
      reactionsMenuPosition
    };
  }

  getUrlToMessage() {
    return getUrlToMessage(this);
  }

  getSelectedMessagesText() {
    return getSelectedMessagesText(this);
  }

  getQuotedText() {
    return getRichSelection(this.target);
  }

  handleRepay() {
    return handleRepay(this);
  }

  getMessageLanguage() {
    return getMessageLanguage(this);
  }

  getPollTextWithEntities(message) {
    return getPollTextWithEntities(this, message);
  }
}
