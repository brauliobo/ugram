var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import accumulate from '@helpers/array/accumulate';
import memoizeAsyncWithTTL from '@helpers/memoizeAsyncWithTTL';
import safeAssign from '@helpers/object/safeAssign';
import rootScope from '@lib/rootScope';
import { setReservedStars } from '@stores/stars';
import { PAYMENT_REJECTED } from '@components/chat/paidMessagesInterceptor';
import showPriceChangedTooltip from '@components/chat/priceChangedInterceptor/priceChangedTooltip';
class PriceChangedInterceptor {
    constructor(args) {
        this.pendingRequests = [];
        safeAssign(this, args);
        this.getStarsAmountForUser = memoizeAsyncWithTTL((userId) => this.managers.appUsersManager.getStarsAmount(userId, true), (userId) => userId, 1000);
    }
    init() {
        this.listenerSetter.add(rootScope)('insufficent_stars_for_message', (_a) => __awaiter(this, [_a], void 0, function* ({ requestId, messageCount, invokeApiArgs, reservedStars }) {
            reservedStars && setReservedStars(prev => Math.max(0, prev - reservedStars));
            const apiCallParams = invokeApiArgs[1];
            const peer = 'peer' in apiCallParams ? apiCallParams.peer : 'to_peer' in apiCallParams ? apiCallParams.to_peer : undefined;
            if (!peer || !('allow_paid_stars' in apiCallParams))
                return;
            const peerId = yield this.managers.appPeersManager.getPeerId(peer);
            if (peerId !== this.chat.peerId)
                return;
            const starsAmount = yield this.getAndUpdateStarsAmountIfNecessary(peerId);
            this.chat.updateStarsAmount(starsAmount);
            this.handleNewRepayRequest({
                starsAmount,
                requestId,
                messageCount
            });
        }));
        this.listenerSetter.add(rootScope)('fulfill_repaid_message', ({ requestId }) => {
            this.pendingRequests = this.pendingRequests.filter(r => r.id !== requestId);
            if (!this.pendingRequests.length)
                this.closeTooltip();
        });
    }
    getAndUpdateStarsAmountIfNecessary(peerId) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!peerId.isUser())
                return this.managers.appPeersManager.getStarsAmount(peerId);
            const starsAmount = yield this.getStarsAmountForUser(peerId.toUserId());
            yield this.managers.appUsersManager.updateCachedUserFullStarsAmount(peerId.toUserId(), starsAmount);
            return starsAmount;
        });
    }
    handleNewRepayRequest({ starsAmount, messageCount, requestId }) {
        if (this.openedTooltip && this.openedTooltip.withStarsAmount !== starsAmount) {
            this.closeTooltip();
        }
        if (!this.openedTooltip)
            this.openedTooltip = {
                close: this.openTooltip(starsAmount),
                withStarsAmount: starsAmount
            };
        this.pendingRequests.push({
            id: requestId,
            messageCount
        });
    }
    openTooltip(starsAmount) {
        const onResend = () => {
            this.confirmResend({
                pendingRequests: [...this.pendingRequests]
            });
        };
        const { close } = showPriceChangedTooltip({
            starsAmount,
            chat: this.chat,
            onResend
        });
        return close;
    }
    closeTooltip() {
        var _a;
        (_a = this.openedTooltip) === null || _a === void 0 ? void 0 : _a.close();
        this.openedTooltip = undefined;
    }
    confirmResend(_a) {
        return __awaiter(this, arguments, void 0, function* ({ pendingRequests }) {
            const messageCount = accumulate(pendingRequests.map(r => r.messageCount), 0);
            const preparedPaymentResult = yield this.chat.input.paidMessageInterceptor.prepareStarsForPayment(messageCount);
            if (preparedPaymentResult === PAYMENT_REJECTED)
                return;
            yield Promise.all(pendingRequests.map(({ id }) => this.managers.appMessagesManager.confirmRepayRequest(id, preparedPaymentResult)));
        });
    }
    cleanup() {
        this.pendingRequests = [];
        this.closeTooltip();
    }
}
export default PriceChangedInterceptor;
