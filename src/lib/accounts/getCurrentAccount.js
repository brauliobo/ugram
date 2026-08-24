import { getCurrentAccountFromURL } from '@lib/accounts/getCurrentAccountFromURL';
export const getCurrentAccount = (() => {
    let result;
    return () => (result !== null && result !== void 0 ? result : (result = getCurrentAccountFromURL(window.location.href)));
})();
