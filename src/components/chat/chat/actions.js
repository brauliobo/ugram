import rootScope from '@lib/rootScope';
import {SEND_PAID_WITH_STARS_DELAY} from '@appManagers/constants';
import mediaSizes, {ScreenSize} from '@helpers/mediaSizes';
import apiManagerProxy from '@lib/apiManagerProxy';
import {setReservedStars} from '@stores/stars';
import PopupElement from '@components/popups';
import PopupStars from '@components/popups/stars';
import {
  getPendingPaidReactionKey,
  PENDING_PAID_REACTION_SENT_ABORT_REASON,
  PENDING_PAID_REACTIONS
} from '@components/chat/reactions';
import showUndoablePaidTooltip, {paidReactionLangKeys} from '@components/chat/undoablePaidTooltip.js';
import namedPromises from '@helpers/namedPromises';
import {getCurrentNewMediaPopup} from '@components/popups/newMedia';
import {readChatChromeSnapshot} from '@components/chat/chatChrome';
import appNavigationController from '@components/appNavigationController';
import {LEFT_COLUMN_ACTIVE_CLASSNAME} from '@components/sidebarLeft';
import {createValueSignal} from '@components/chat/chat/shared';

export const actionMethods = {
  async canGiftPremium() {
    const peerId = this.peerId;
    if(!peerId.isUser()) {
      return false;
    }
    const [canGiftPremium, isPremiumPurchaseBlocked] = await Promise.all([
      this.managers.appProfileManager.canGiftPremium(this.peerId.toUserId()),
      apiManagerProxy.isPremiumPurchaseBlocked()
    ]);
    return peerId.isUser() && canGiftPremium && !isPremiumPurchaseBlocked;
  },

  async openWebApp(options) {
    Object.assign(options, this.getMessageSendingParams());
    options.peerId ??= this.peerId;
    return this.appImManager.openWebApp(options);
  },

  async sendReaction(options) {
    const isPaidReaction = options.reaction._ === 'reactionPaid';
    const count = options.count ?? 1;
    if(isPaidReaction) {
      const key = getPendingPaidReactionKey(options.message);
      let pending = PENDING_PAID_REACTIONS.get(key);
      const hadPending = !!pending;
      const requiredStars = (pending ? pending.count() : 0) + count;
      if(+this.stars() < requiredStars) {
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
          if(abortController.signal.reason !== PENDING_PAID_REACTION_SENT_ABORT_REASON) {
            setReservedStars((reservedStars) => reservedStars - pending.count());
          }
          rootScope.dispatchEventSingle('messages_reactions', [{
            message: this.getMessageByPeer(options.message.peerId, options.message.mid),
            changedResults: [],
            removedResults: []
          }]);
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
      pending.setCount((_count) => _count + count);
      pending.setSendTime(Date.now() + SEND_PAID_WITH_STARS_DELAY);
      pending.sendTimeout = window.setTimeout(() => {
        const pendingCount = pending.count();
        pending.abortController.abort(PENDING_PAID_REACTION_SENT_ABORT_REASON);
        this.managers.appReactionsManager.sendReaction({...options, count: pendingCount});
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
    }
    const messageReactions = await this.managers.appReactionsManager.sendReaction({
      ...options,
      count: isPaidReaction ? 0 : count,
      onlyReturn: isPaidReaction
    });
    if(isPaidReaction) {
      const {message} = options;
      message.reactions = messageReactions;
      rootScope.dispatchEventSingle('messages_reactions', [{
        message,
        changedResults: [messageReactions.results[0]],
        removedResults: []
      }]);
    }
  },

  updateStarsAmount(starsAmount) {
    this.starsAmount = starsAmount;
    this.input.setStarsAmount(starsAmount);
    getCurrentNewMediaPopup()?.setStarsAmount(starsAmount);
  },

  async getAutoDeletePeriod() {
    const snapshot = readChatChromeSnapshot(this.peerId);
    return {
      cached: true,
      result: Promise.resolve(snapshot.autoDeletePeriod)
    };
  },

  async openAutoDeleteMessagesCustomTimePopup() {
    const {popup: {default: AutoDeleteMessagesCustomTimePopup}, autoDeletePeriod} = await namedPromises({
      popup: import('@components/sidebarLeft/tabs/autoDeleteMessages/customTimePopup'),
      autoDeletePeriod: Promise.resolve(this.getAutoDeletePeriod()).then((ackedResult) => ackedResult?.result)
    });
    new AutoDeleteMessagesCustomTimePopup({
      descriptionLangKey: this.isBroadcast ? 'AutoDeleteMessages.InfoChannel' : 'AutoDeleteMessages.InfoChat',
      period: autoDeletePeriod,
      onFinish: (period) => {
        this.managers.appPrivacyManager.setAutoDeletePeriodFor(this.peerId, period);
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
