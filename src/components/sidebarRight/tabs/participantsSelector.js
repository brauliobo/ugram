import deferredPromise from '@helpers/cancellablePromise';
import AppSelectPeers from '@components/appSelectPeers';
import { createRoot } from 'solid-js';
export function createSelectorForTab(options) {
    const deferred = deferredPromise();
    let selector;
    createRoot((dispose) => {
        options.middleware.onClean(() => {
            dispose();
            deferred.resolve();
        });
        selector = new AppSelectPeers(Object.assign(Object.assign({}, options), { multiSelect: false, headerSearch: true, placeholder: 'SearchPlaceholder', meAsSaved: false, onFirstRender: () => {
                deferred.resolve();
            } }));
    });
    return { selector, loadPromise: deferred };
}
export function createSelectorForParticipants(options) {
    return createSelectorForTab(Object.assign(Object.assign({}, options), { peerType: ['channelParticipants'] }));
}
