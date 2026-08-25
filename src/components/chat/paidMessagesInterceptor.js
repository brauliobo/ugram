var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { SEND_PAID_WITH_STARS_DELAY } from '@appManagers/constants';
import useStars, { setReservedStars } from '@stores/stars';
import { MOUNT_CLASS_TO } from '@config/debug';
import rootScope from '@lib/rootScope';
import { i18n } from '@lib/langPack';
import noop from '@helpers/noop';
import confirmationPopup from '@components/confirmationPopup';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import PopupStars from '@components/popups/stars';
import PopupElement from '@components/popups';
import showUndoablePaidTooltip, {paidMessagesLangKeys} from '@components/chat/undoablePaidTooltip.js';
import createPendingUndoableMessage from '@components/chat/pendingUndoableMessage';
import { useAppState } from '@stores/appState';
var UserConfirmationResult;
(function (UserConfirmationResult) {
    /**
     * In case 'Don't show again' was checked previously
     */
    UserConfirmationResult[UserConfirmationResult["Skipped"] = 0] = "Skipped";
    UserConfirmationResult[UserConfirmationResult["Confirmed"] = 1] = "Confirmed";
    UserConfirmationResult[UserConfirmationResult["Rejected"] = 2] = "Rejected";
})(UserConfirmationResult || (UserConfirmationResult = {}));
;
export const PAYMENT_REJECTED = Symbol('Payment rejected');
class PaidMessagesInterceptor {
    constructor(chat, managers) {
        this.chat = chat;
        this.managers = managers;
        this.pendingUndoableMessage = createPendingUndoableMessage();
    }
    dispose() {
        this.pendingUndoableMessage.dispose();
    }
    static get starsBalance() {
        return +this.rawStars();
    }
    /**
     * The starsAmount better be provided by this interceptor and then passed manually to the send method
     * to make sure we don't accidentally send stars in a case that might have not been handled
     */
    prepareStarsForPayment(messageCount) {
        return __awaiter(this, void 0, void 0, function* () {
            const { peerId, starsAmount } = this.chat;
            if (!starsAmount)
                return;
            const totalStarsAmount = messageCount * starsAmount;
            if (PaidMessagesInterceptor.starsBalance < totalStarsAmount) {
                this.pendingUndoableMessage.abort();
                PopupElement.createPopup(PopupStars, { spendPurposePeerId: peerId });
                return PAYMENT_REJECTED;
            }
            const userConfirmation = yield PaidMessagesInterceptor.checkIfUserReallyWantsToPay({ peerId, messageCount, starsAmount, withDontShowAgain: true });
            if (userConfirmation === UserConfirmationResult.Rejected)
                return PAYMENT_REJECTED;
            const canUndo = (PaidMessagesInterceptor.canUndoMessageSending({ userConfirmation, messageCount, starsAmount }) ||
                !!this.pendingUndoableMessage.messageCount() // Allow undo if there's some pending undoable messages already
            );
            if (canUndo) {
                setReservedStars(prev => prev + totalStarsAmount);
                this.pendingUndoableMessage.setReserved(prev => prev + totalStarsAmount);
                this.triggerUndoableMessages({ peerId, messageCount, starsAmount });
            }
            return { starsAmount, canUndo };
        });
    }
    static canUndoMessageSending(args) {
        const { messageCount, starsAmount, userConfirmation } = args;
        if (UserConfirmationResult.Skipped !== userConfirmation)
            return false;
        return (starsAmount >= this.MIN_UNDO_SENDING_PARAMS.starsAmount ||
            messageCount >= this.MIN_UNDO_SENDING_PARAMS.messageCount);
    }
    /**
     * Static method - to be used outside a chat instance
     *
     * The starsAmount better be provided by this interceptor and then passed manually to the send method
     * to make sure we don't accidentally send stars in a case that might have not been handled
     */
    static prepareStarsForPayment(args) {
        return __awaiter(this, void 0, void 0, function* () {
            const { peerId, messageCount } = args;
            const starsAmount = yield rootScope.managers.appPeersManager.getStarsAmount(peerId);
            if (!starsAmount)
                return;
            const totalStarsAmount = messageCount * starsAmount;
            if (PaidMessagesInterceptor.starsBalance < totalStarsAmount) {
                PopupElement.createPopup(PopupStars, { spendPurposePeerId: peerId });
                return PAYMENT_REJECTED;
            }
            const userConfirmation = yield PaidMessagesInterceptor.checkIfUserReallyWantsToPay({ peerId, messageCount, starsAmount, withDontShowAgain: false });
            if (userConfirmation === UserConfirmationResult.Rejected)
                return PAYMENT_REJECTED;
            return { starsAmount, canUndo: false };
        });
    }
    static checkIfUserReallyWantsToPay(_a) {
        return __awaiter(this, arguments, void 0, function* ({ peerId, messageCount, starsAmount, withDontShowAgain }) {
            const totalStarsAmount = starsAmount * messageCount;
            let onNotShowAgain = noop;
            if (withDontShowAgain) {
                const { dontShowPaidMessageWarningFor = [] } = yield rootScope.managers.appStateManager.getState();
                const shouldShowWarning = !dontShowPaidMessageWarningFor.includes(peerId);
                if (!shouldShowWarning)
                    return UserConfirmationResult.Skipped;
                onNotShowAgain = () => {
                    const [, setAppState] = useAppState();
                    setAppState('dontShowPaidMessageWarningFor', [...dontShowPaidMessageWarningFor, peerId]);
                };
            }
            try {
                const dontShowAgain = yield confirmationPopup({
                    titleLangKey: 'ConfirmPayment',
                    descriptionLangKey: messageCount > 1 ?
                        'PaidMessages.UserChargesForMultipleMessageWarning' :
                        'PaidMessages.UserChargesForOneMessageWarning',
                    descriptionLangArgs: [
                        yield wrapPeerTitle({ peerId, onlyFirstName: true }),
                        i18n('Stars', [starsAmount]),
                        i18n('Stars', [totalStarsAmount]),
                        ...(messageCount > 1 ? [messageCount] : [])
                    ],
                    checkbox: withDontShowAgain ? {
                        text: 'DontAskAgain'
                    } : undefined,
                    button: {
                        langKey: 'PaidMessages.PayForMessages',
                        langArgs: [messageCount]
                    }
                });
                if (withDontShowAgain && dontShowAgain)
                    onNotShowAgain();
            }
            catch (_b) {
                return UserConfirmationResult.Rejected;
            }
            return UserConfirmationResult.Confirmed;
        });
    }
    triggerUndoableMessages({ peerId, messageCount, starsAmount }) {
        this.pendingUndoableMessage.setMessageCount(prev => prev + messageCount);
        this.pendingUndoableMessage.setSendTime(Date.now() + SEND_PAID_WITH_STARS_DELAY);
        if (!this.pendingUndoableMessage.timeoutId) {
            showUndoablePaidTooltip(Object.assign({ sendTime: this.pendingUndoableMessage.sendTime, titleCount: this.pendingUndoableMessage.messageCount, subtitleCount: () => this.pendingUndoableMessage.messageCount() * starsAmount, onUndo: () => void this.pendingUndoableMessage.abort() }, paidMessagesLangKeys));
        }
        this.pendingUndoableMessage.softReset();
        this.pendingUndoableMessage.signal.addEventListener('abort', () => {
            this.managers.appMessagesManager.cancelQueuedPaidMessages(peerId);
            this.pendingUndoableMessage.resetGlobalReserved();
            this.pendingUndoableMessage.reset();
        });
        this.pendingUndoableMessage.timeoutId = self.setTimeout(() => {
            this.managers.appMessagesManager.sendQueuedPaidMessages(peerId);
            this.pendingUndoableMessage.reset();
        }, SEND_PAID_WITH_STARS_DELAY);
    }
}
PaidMessagesInterceptor.rawStars = useStars();
/**
 * Mininum required params to make the message(s) undoable
 *
 * (Editable through global class attached to the window)
 */
PaidMessagesInterceptor.MIN_UNDO_SENDING_PARAMS = {
    starsAmount: 100,
    messageCount: 3
};
// private static MIN_UNDO_SENDING_PARAMS = {
//   starsAmount: 2,
//   messageCount: 3
// };
PaidMessagesInterceptor.PaymentRejectedSymbol = PAYMENT_REJECTED;
export default PaidMessagesInterceptor;
MOUNT_CLASS_TO['PaidMessagesInterceptor'] = PaidMessagesInterceptor;
