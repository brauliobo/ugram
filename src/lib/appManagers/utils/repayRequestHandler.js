import assumeType from '@helpers/assumeType';
import safeAssign from '@helpers/object/safeAssign';
const INSUFFICIENT_STARS_FOR_MESSAGE_PREFIX = 'ALLOW_PAYMENT_REQUIRED_';
export default class RepayRequestHandler {
    constructor(args) {
        this.repayRequestsSeed = 0;
        this.repayRequests = new Map();
        safeAssign(this, args);
    }
    static canHandleError(error) {
        var _a;
        return error.code === 403 && ((_a = error.type) === null || _a === void 0 ? void 0 : _a.startsWith(INSUFFICIENT_STARS_FOR_MESSAGE_PREFIX));
    }
    static attachInvokeArgsToError(error, invokeApiArgs) {
        return Object.assign(Object.assign({}, error), { invokeApiArgs: invokeApiArgs });
    }
    tryRegisterRequest({ error, messageCount, repayCallback, paidStars, wereStarsReserved }) {
        assumeType(error);
        if (!RepayRequestHandler.canHandleError(error) || !error.invokeApiArgs)
            return;
        const requiredStars = +error.type.replace(INSUFFICIENT_STARS_FOR_MESSAGE_PREFIX, '');
        if (isNaN(requiredStars))
            return;
        const requestId = ++this.repayRequestsSeed;
        this.repayRequests.set(requestId, repayCallback);
        this.rootScope.dispatchEvent('insufficent_stars_for_message', {
            messageCount,
            requestId,
            invokeApiArgs: error.invokeApiArgs,
            reservedStars: wereStarsReserved ? paidStars : undefined
        });
        return {
            id: requestId,
            messageCount
        };
    }
    removeRepayRequest(requestId) {
        this.repayRequests.delete(requestId) &&
            this.rootScope.dispatchEvent('fulfill_repaid_message', { requestId });
    }
    confirmRepayRequest(requestId, confirmedPaymentResult) {
        const repayCallback = this.repayRequests.get(requestId);
        this.removeRepayRequest(requestId);
        repayCallback === null || repayCallback === void 0 ? void 0 : repayCallback({ confirmedPaymentResult });
    }
    cancelRepayRequest(requestId) {
        this.removeRepayRequest(requestId);
    }
}
