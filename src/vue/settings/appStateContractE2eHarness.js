import {mountVue} from '@/vue';
import {createAppStateSource} from '@stores/appStateSource';
import {createAppStateAdapter} from '@/vue/adapters/appState';
import AppStateContractHarness from '@/vue/settings/AppStateContractHarness.vue';

export function mountAppStateContractE2eHarness() {
  let listenerCount = 0;
  const source = createAppStateSource({persist: () => Promise.resolve()});
  const subscribe = source.subscribe;
  source.subscribe = (listener) => {
    listenerCount += 1;
    const unsubscribe = subscribe(listener);
    return () => {
      listenerCount -= 1;
      unsubscribe();
    };
  };
  source.setSilent({
    authState: {_: 'authStateSignedOut'},
    settings: {passcode: {enabled: false}}
  });
  const host = document.createElement('div');
  document.body.append(host);
  const mounted = mountVue({
    component: AppStateContractHarness,
    props: {appStateAdapter: createAppStateAdapter(source)},
    target: host
  });
  const api = {
    destroy() {
      mounted.unmount();
      host.remove();
      delete window.__appStateContractE2E;
    },
    enablePasscode() {
      source.setSilent('settings', 'passcode', 'enabled', true);
    },
    getListenerCount: () => listenerCount
  };
  window.__appStateContractE2E = api;
  return api;
}
