import mediaSizes, {ScreenSize} from '@helpers/mediaSizes';
import {prefetchStars, setReservedStars} from '@stores/stars';
import PopupElement from '@components/popups';
import PopupStars from '@components/popups/stars';
import {
  getPendingPaidReactionKey,
  PENDING_PAID_REACTION_SENT_ABORT_REASON,
  PENDING_PAID_REACTIONS
} from '@components/chat/reactions';
import uiEvents, {UI_EVENTS} from '@/ui/uiEvents';
import {toastNew} from '@components/toast';
import showUndoablePaidTooltip, {paidReactionLangKeys} from '@components/chat/undoablePaidTooltip.js';
import {getCurrentNewMediaPopup} from '@components/popups/newMedia';
import {readChatChromeSnapshot} from '@components/chat/chatChrome';
import appNavigationController from '@components/appNavigationController';
import {LEFT_COLUMN_ACTIVE_CLASSNAME} from '@components/sidebarLeft';
import {createValueSignal} from '@components/chat/chat/shared';
import backend from '@backend';
import {SEND_PAID_WITH_STARS_DELAY} from '@backend/constants';

export const actionMethods = {
  async canGiftPremium() {
    const peerId = this.peerId;
    if(!peerId.isUser() || !backend.supports('payments.premium')) {
      return false;
    }
    const peer = backend.peers.peek(peerId) || await backend.peers.get(peerId);
    if(backend.model.peer.isPremium(peer) || backend.model.peer.isBotForumView(peer)) {
      return false;
    }
    const giftCodeOptions = await backend.payments.getPremiumGiftCodeOptions();
    const availability = backend.session.peekAvailability();
    const currentPeer = backend.peers.peek(peerId);
    return peerId.isUser() &&
      availability.premiumPurchase &&
      !backend.model.peer.isPremium(currentPeer) &&
      giftCodeOptions.some((option) => backend.model.gift.isSingleUserOption(option));
  },

  async openWebApp(options) {
    Object.assign(options, this.getMessageSendingParams());
    options.peerId ??= this.peerId;
    return this.appImManager.openWebApp(options);
  },

  async sendReaction(options) {
    const isPaidReaction = backend.model.reaction.isPaid(options.reaction);
    const count = options.count ?? 1;
    if(isPaidReaction) {
      const middleware = this.middlewareHelper.get();
      if(this.stars() === undefined) {
        await prefetchStars(middleware);
      }
      if(!middleware()) {
        return;
      }
      const key = getPendingPaidReactionKey(options.message);
      let pending = PENDING_PAID_REACTIONS.get(key);
      const hadPending = !!pending;
      if(+this.stars() < count) {
        if(pending) {
          pending.abortController.abort();
        }
        PopupElement.createPopup(PopupStars, {
          itemPrice: count,
          onTopup: () => {
            this.sendReaction(options);
          },
          purpose: 'reaction',
          peerId: this.peerId,
          spendPurposePeerId: this.peerId
        });
        return;
      }
      if(!pending) {
        const [countSignal, setCount] = createValueSignal(0);
        const [sendTime, setSendTime] = createValueSignal(0);
        const abortController = new AbortController();
        abortController.signal.addEventListener('abort', () => {
          clearTimeout(pending.sendTimeout);
          pending.setSendTime(0);
          PENDING_PAID_REACTIONS.delete(key);
          const wasSent = abortController.signal.reason === PENDING_PAID_REACTION_SENT_ABORT_REASON;
          if(!wasSent) {
            setReservedStars((reservedStars) => reservedStars - pending.count());
            this.showReactionsPreview(options.message, []);
          }
        });
        PENDING_PAID_REACTIONS.set(key, pending = {
          count: countSignal,
          setCount,
          sendTime,
          setSendTime,
          sendTimeout: 0,
          abortController
        });
      } else {
        clearTimeout(pending.sendTimeout);
      }
      const abortSignal = pending.abortController.signal;
      pending.setCount((_count) => _count + count);
      pending.setSendTime(Date.now() + SEND_PAID_WITH_STARS_DELAY);
      pending.sendTimeout = window.setTimeout(() => {
        const pendingCount = pending.count();
        pending.abortController.abort(PENDING_PAID_REACTION_SENT_ABORT_REASON);
        void backend.reactions.sendReaction({...options, count: pendingCount}).catch(() => {
          setReservedStars((reservedStars) => Math.max(0, reservedStars - pendingCount));
          this.showReactionsPreview(options.message, []);
          toastNew({langPackKey: 'Error.AnError'});
        });
      }, SEND_PAID_WITH_STARS_DELAY);
      setReservedStars((reservedStars) => reservedStars + count);
      if(!hadPending) {
        showUndoablePaidTooltip({
          titleCount: pending.count,
          subtitleCount: pending.count,
          sendTime: pending.sendTime,
          onUndo: () => void pending.abortController.abort(),
          ...paidReactionLangKeys
        });
      }
      const preview = await backend.reactions.previewPaid(options);
      if(!abortSignal.aborted) {
        pending.preview = preview;
        pending.base = backend.messages.peek(options.message.peerId, backend.model.message.id(options.message)).reactions;
        this.showReactionsPreview(options.message, [preview.results[0]]);
      }
      return;
    }
    await backend.reactions.sendReaction({
      ...options,
      count
    });
  },

  showReactionsPreview({peerId, mid}, changedResults) {
    const message = backend.messages.peek(peerId, mid);
    uiEvents.emit(UI_EVENTS.REACTIONS_PREVIEW, [{message, changedResults, removedResults: []}]);
  },

  updateStarsAmount(starsAmount) {
    this.starsAmount = starsAmount;
    this.input.setStarsAmount(starsAmount);
    getCurrentNewMediaPopup()?.setStarsAmount(starsAmount);
  },

  getAutoDeletePeriod() {
    return readChatChromeSnapshot(this.peerId).autoDeletePeriod;
  },

  async openAutoDeleteMessagesCustomTimePopup() {
    const {default: AutoDeleteMessagesCustomTimePopup} = await import('@components/sidebarLeft/tabs/autoDeleteMessages/customTimePopup');
    const autoDeletePeriod = this.getAutoDeletePeriod();
    new AutoDeleteMessagesCustomTimePopup({
      descriptionLangKey: this.isBroadcast ? 'AutoDeleteMessages.InfoChannel' : 'AutoDeleteMessages.InfoChat',
      period: autoDeletePeriod,
      onFinish: (period) => {
        backend.privacy.setPeerAutoDeletePeriod(this.peerId, period);
      }
    }).show();
  },

  toggleChatIfMedium() {
    if(mediaSizes.activeScreen === ScreenSize.medium && document.body.classList.contains(LEFT_COLUMN_ACTIVE_CLASSNAME)) {
      this.appImManager.setPeer({peerId: this.peerId});
      return true;
    }
    return false;
  },

  pop() {
    if(this.toggleChatIfMedium()) {
      return;
    }
    const isFirstChat = this.appImManager.chats.indexOf(this) === 0;
    appNavigationController.back(isFirstChat ? 'im' : 'chat');
  },

  /**
   * returns false if this is the only chat
   */
  popIfMoreThanOne() {
    if(this.toggleChatIfMedium()) {
      return true;
    }
    const isFirstChat = this.appImManager.chats.indexOf(this) === 0;
    if(isFirstChat) {
      return false;
    }
    appNavigationController.back('chat');
    return true;
  }
};
