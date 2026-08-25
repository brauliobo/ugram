import deferredPromise from '@helpers/cancellablePromise';
import AppSelectPeers from '@components/appSelectPeers';
export function createSelectorForTab(options) {
    const deferred = deferredPromise();
    options.middleware.onClean(() => {
        deferred.resolve();
    });
    const selector = new AppSelectPeers(Object.assign(Object.assign({}, options), { multiSelect: false, headerSearch: true, placeholder: 'SearchPlaceholder', meAsSaved: false, onFirstRender: () => {
        deferred.resolve();
    } }));
    return { selector, loadPromise: deferred };
}
export function createSelectorForParticipants(options) {
    return createSelectorForTab(Object.assign(Object.assign({}, options), { peerType: ['channelParticipants'] }));
}
