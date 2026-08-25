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
            return (async() => ({
                langPackKey,
                args: isFree ? [await peerTitleResult] : [+action.stars, await peerTitleResult]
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
