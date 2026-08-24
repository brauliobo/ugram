var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import AppSelectPeers from '@components/appSelectPeers';
import showLimitPopup from '@components/popups/limit';
import { wrapFormattedDuration } from '@components/wrappers/wrapDuration';
import deferredPromise from '@helpers/cancellablePromise';
import formatDuration from '@helpers/formatDuration';
import { getMiddleware } from '@helpers/middleware';
import tsNow from '@helpers/tsNow';
import { i18n } from '@lib/langPack';
import rootScope from '@lib/rootScope';
/**
 * expect chat migration
 */
export function handleChannelsTooMuch(getPromise) {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            return yield getPromise();
        }
        catch (err) {
            if (err.type === 'CHANNELS_TOO_MUCH') {
                yield showChannelsTooMuchPopup();
                return handleChannelsTooMuch(getPromise);
            }
            throw err;
        }
    });
}
export function showChannelsTooMuchPopup() {
    return __awaiter(this, void 0, void 0, function* () {
        const inactiveChannels = yield rootScope.managers.appChatsManager.getInactiveChannels();
        const deferred = deferredPromise();
        showLimitPopup('channels', (popup) => __awaiter(this, void 0, void 0, function* () {
            const middlewareHelper = getMiddleware();
            popup.addEventListener('closeAfterTimeout', () => {
                deferred.reject();
                middlewareHelper.destroy();
            });
            const datesMap = new Map();
            const selector = new AppSelectPeers({
                middleware: middlewareHelper.get(),
                // @ts-ignore
                appendTo: popup.body,
                onChange: (value) => {
                    if (!value) {
                        mainButton.element.replaceChildren(...mainButtonChildren);
                        mainButton.callback = mainButtonCallback;
                    }
                    else if (value) {
                        mainButton.element.replaceChildren(i18n('LeaveCommunities', [value]));
                        mainButton.callback = () => __awaiter(this, void 0, void 0, function* () {
                            const peerIds = selector.getSelected();
                            for (const peerId of peerIds) {
                                yield rootScope.managers.appChatsManager.leave(peerId.toChatId());
                            }
                            deferred.resolve();
                        });
                    }
                },
                onFirstRender: () => {
                    popup.show();
                    selector.checkForTriggers(); // ! due to zero height before mounting
                    selector.scrollable.onAdditionalScroll();
                },
                multiSelect: true,
                noSearch: true,
                sectionNameLangPackKey: 'LeastActiveCommunities',
                avatarSize: 'abitbigger',
                managers: rootScope.managers,
                peerType: [],
                getSubtitleForElement: (peerId) => __awaiter(this, void 0, void 0, function* () {
                    const date = datesMap.get(peerId);
                    const duration = tsNow(true) - date;
                    return i18n('InactiveChannel', [
                        (yield rootScope.managers.appPeersManager.isBroadcast(peerId)) ?
                            i18n('InactiveChannel.Broadcast') :
                            i18n('InactiveChannel.Group'),
                        wrapFormattedDuration(formatDuration(duration, 1))
                    ]);
                })
            });
            selector.scrollable.attachBorderListeners();
            const peerIds = inactiveChannels.map(({ id, date }) => {
                const peerId = id.toPeerId(true);
                datesMap.set(peerId, date);
                return peerId;
            });
            selector.renderResultsFunc(peerIds);
            // @ts-ignore
            const mainButton = popup.buttons[0];
            const mainButtonChildren = [...mainButton.element.children];
            const mainButtonCallback = mainButton.callback;
        }));
        return deferred;
    });
}
