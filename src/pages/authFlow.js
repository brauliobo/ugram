let activeCard = null;
const authNavigationListeners = new Set();
export function getCurrentAuthCard() {
    return activeCard;
}
export function subscribeAuthNavigation(listener) {
    authNavigationListeners.add(listener);
    return () => authNavigationListeners.delete(listener);
}
export function navigateAuth(spec) {
    activeCard = spec;
    authNavigationListeners.forEach((listener) => listener(spec));
}
if (import.meta.hot)
    import.meta.hot.accept();
