import accumulate from '@helpers/array/accumulate';
import memoizeAsyncWithTTL from '@helpers/memoizeAsyncWithTTL';
import safeAssign from '@helpers/object/safeAssign';
import { setReservedStars } from '@stores/stars';
import { PAYMENT_REJECTED } from '@components/chat/paidMessagesInterceptor';
import showPriceChangedTooltip from '@components/chat/priceChangedInterceptor/priceChangedTooltip';
import backend, {BACKEND_EVENTS} from '@backend';
class PriceChangedInterceptor {
    constructor(args) {
        this.pendingRequests = [];
        safeAssign(this, args);
        this.getStarsAmountForUser = memoizeAsyncWithTTL((userId) => backend.users.getStarsAmount(userId, true), (userId) => userId, 1000);
    }
    init() {
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.INSUFFICIENT_STARS_FOR_MESSAGE, async({ requestId, messageCount, invokeApiArgs, reservedStars }) => {
            reservedStars && setReservedStars(prev => Math.max(0, prev - reservedStars));
            const apiCallParams = invokeApiArgs[1];
            const peer = 'peer' in apiCallParams ? apiCallParams.peer : 'to_peer' in apiCallParams ? apiCallParams.to_peer : undefined;
            if (!peer || !('allow_paid_stars' in apiCallParams))
                return;
            const peerId = await backend.peers.getPeerId(peer);
            if (peerId !== this.chat.peerId)
                return;
            const starsAmount = await this.getAndUpdateStarsAmountIfNecessary(peerId);
            this.chat.updateStarsAmount(starsAmount);
            this.handleNewRepayRequest({
                starsAmount,
                requestId,
                messageCount
            });
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.FULFILL_REPAID_MESSAGE, ({ requestId }) => {
            this.pendingRequests = this.pendingRequests.filter(r => r.id !== requestId);
            if (!this.pendingRequests.length)
                this.closeTooltip();
        }));
    }
    async getAndUpdateStarsAmountIfNecessary(peerId) {
        if (!peerId.isUser())
            return backend.peers.getStarsAmount(peerId);
        const starsAmount = await this.getStarsAmountForUser(peerId.toUserId());
        await backend.users.updateCachedUserFullStarsAmount(peerId.toUserId(), starsAmount);
        return starsAmount;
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
    async confirmResend({ pendingRequests }) {
        const messageCount = accumulate(pendingRequests.map(r => r.messageCount), 0);
        const preparedPaymentResult = await this.chat.input.paidMessageInterceptor.prepareStarsForPayment(messageCount);
        if (preparedPaymentResult === PAYMENT_REJECTED)
            return;
        await Promise.all(pendingRequests.map(({ id }) => backend.messages.confirmRepayRequest(id, preparedPaymentResult)));
    }
    cleanup() {
        this.pendingRequests = [];
        this.closeTooltip();
    }
}
export default PriceChangedInterceptor;
