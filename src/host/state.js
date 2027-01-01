import {requireHostProxy} from '@/host/runtime';

export const state = Object.freeze({
  loadAll() {
    return requireHostProxy('state.loadAll').loadAllStates();
  },
  loadCurrentAccount() {
    return requireHostProxy('state.loadCurrentAccount').loadCurrentAccountState();
  },
  notifyLanguageChange(language) {
    return requireHostProxy('state.notifyLanguageChange').onLanguageChange(language);
  },
  peek() {
    return requireHostProxy('state.peek').mirrors.state;
  },
  peekCommonSettings() {
    return requireHostProxy('state.peekCommonSettings').mirrors.commonSettings;
  },
  sendAccount(accountNumber, accountState) {
    return requireHostProxy('state.sendAccount').sendAccountState(accountNumber, accountState);
  },
  sendAll(loadedStates, skipAccountNumber) {
    return requireHostProxy('state.sendAll').sendAllStates(loadedStates, skipAccountNumber);
  },
  subscribe(listener) {
    return requireHostProxy('state.subscribe').mirrorHub.subscribe('state', listener);
  },
  subscribeCommonSettings(listener) {
    return requireHostProxy('state.subscribeCommonSettings').mirrorHub.subscribe('commonSettings', listener);
  }
});

export default state;
