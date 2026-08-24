var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
export function getPriceChangedActionMessageLangParams(action, isBroadcast, peerTitle) {
    var _a;
    const isFree = !+(action === null || action === void 0 ? void 0 : action.stars);
    const allowedDirectMessages = (_a = action === null || action === void 0 ? void 0 : action.pFlags) === null || _a === void 0 ? void 0 : _a.broadcast_messages_allowed;
    if (isBroadcast) {
        const peerTitleResult = peerTitle();
        const langPackKey = allowedDirectMessages ?
            (isFree ? 'PaidMessages.ChannelPriceChangedFree' : 'PaidMessages.ChannelPriceChanged') :
            'PaidMessages.ChannelPriceDisabled';
        if (peerTitleResult instanceof Promise) {
            return (() => __awaiter(this, void 0, void 0, function* () {
                return ({
                    langPackKey,
                    args: isFree ? [yield peerTitleResult] : [+action.stars, yield peerTitleResult]
                });
            }))();
        }
        return {
            langPackKey,
            args: isFree ? [peerTitleResult] : [+action.stars, peerTitleResult]
        };
    }
    else {
        return {
            langPackKey: isFree ? 'PaidMessages.GroupPriceChangedFree' : 'PaidMessages.GroupPriceChanged',
            args: [+action.stars]
        };
    }
}
