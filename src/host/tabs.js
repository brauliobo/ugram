import {requireHostProxy} from '@/host/runtime';

export const tabs = Object.freeze({
  consumePendingShare() {
    const proxy = requireHostProxy('tabs.consumePendingShare');
    const share = proxy.share;
    proxy.share = undefined;
    return share;
  },
  peekAllStates() {
    return requireHostProxy('tabs.peekAllStates').getAllTabStates();
  },
  peekHasOpenFor(accountNumber) {
    return requireHostProxy('tabs.peekHasOpenFor').hasTabOpenFor(accountNumber);
  },
  peekPreviousAppVersion() {
    return requireHostProxy('tabs.peekPreviousAppVersion').oldVersion;
  },
  peekOpenCount() {
    return requireHostProxy('tabs.peekOpenCount').getOpenTabsCount();
  },
  peekState() {
    return requireHostProxy('tabs.peekState').getTabState();
  },
  updateState(key, value) {
    return requireHostProxy('tabs.updateState').updateTabState(key, value);
  }
});

export default tabs;
