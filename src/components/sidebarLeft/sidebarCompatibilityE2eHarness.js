import {mountVueRegion, VueRegionMode} from '@/vue';
import PendingSuggestionHost from '@components/sidebarLeft/PendingSuggestionHost.vue';
import NewAuthorization from '@components/sidebarLeft/NewAuthorization.vue';
import {createNewAuthorizationController} from '@components/sidebarLeft/newAuthorizationController';
import {createPendingSuggestionController} from '@components/sidebarLeft/pendingSuggestionController';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import backend from '@backend';

function createSource(initial) {
  const observable = createObservableSnapshot(initial, {equals: () => false});
  return {
    getSnapshot: observable.getSnapshot,
    set: observable.setSnapshot,
    subscribe: observable.subscribe
  };
}

function createAccessor(initial) {
  const source = createSource(initial);
  const accessor = () => source.getSnapshot();
  accessor.subscribe = source.subscribe;
  return {accessor, source};
}

export function mountSidebarCompatibilityE2E() {
  const state = window.__sidebarCompatibilityVueE2E = {
    authConfirmed: 0,
    authDenied: 0,
    destroyed: false,
    frozenActivations: 0
  };
  const host = document.createElement('main');
  host.className = 'sidebar-compatibility-e2e-host';
  const pendingTarget = document.createElement('section');
  pendingTarget.dataset.testid = 'pending-suggestion-host';
  const authorizationTarget = document.createElement('section');
  authorizationTarget.dataset.testid = 'authorization-host';
  host.append(pendingTarget, authorizationTarget);
  document.body.append(host);

  const appStateSource = createSource({appConfig: {freeze_since_date: 1}});
  const appSettingsSource = {
    get: () => ({notifications: {suggested: true}}),
    subscribe: () => () => {}
  };
  const botConnectionReviewsSource = createSource([]);
  const foldersSidebarSource = createSource({isSidebarCollapsed: false});
  const {accessor: pendingSuggestions} = createAccessor(new Set());
  const birthdaySuggestions = {
    contacts: {available: () => false},
    setup: {available: () => false},
    subscribe: () => () => {},
    dispose() {}
  };
  const pendingController = createPendingSuggestionController({
    actions: {
      showFrozenPopup: () => state.frozenActivations++
    },
    appSettingsSource,
    appStateSource,
    birthdaySuggestions,
    botConnectionReviewsSource,
    createEmailSetupSuggestion: () => () => {},
    foldersSidebarSource,
    notificationSupported: false,
    pendingSuggestions,
    webAuthnSupported: false
  });
  const pendingMount = mountVueRegion({
    component: PendingSuggestionHost,
    mode: VueRegionMode.PURE_VAPOR,
    props: {controller: pendingController},
    target: pendingTarget
  });

  const authorizationsSource = createSource([{
    device: 'Safari on iPhone',
    hash: 42,
    location: 'Dubai, UAE'
  }]);
  const originalConfirm = backend.account.confirmUnconfirmedAuthorization;
  const originalReset = backend.account.resetAuthorization;
  backend.account.confirmUnconfirmedAuthorization = async() => true;
  backend.account.resetAuthorization = async() => true;
  const authorizationController = createNewAuthorizationController({
    actions: {
      showAuthorizationConfirmed: () => state.authConfirmed++,
      showAuthorizationPrevented: () => state.authDenied++
    },
    authorizationsSource,
    foldersSidebarSource
  });
  const authorizationMount = mountVueRegion({
    component: NewAuthorization,
    mode: VueRegionMode.PURE_VAPOR,
    props: {controller: authorizationController},
    target: authorizationTarget
  });

  Object.assign(state, {
    destroy() {
      if(state.destroyed) return;
      state.destroyed = true;
      backend.account.confirmUnconfirmedAuthorization = originalConfirm;
      backend.account.resetAuthorization = originalReset;
      pendingController.dispose();
      authorizationController.dispose();
      pendingMount.unmount();
      authorizationMount.unmount();
      host.remove();
    },
    setAuthorizations: authorizationsSource.set,
    setCollapsed: (collapsed) => foldersSidebarSource.set({isSidebarCollapsed: collapsed}),
    setFrozen: (frozen) => appStateSource.set({appConfig: frozen ? {freeze_since_date: 1} : {}})
  });
  return state;
}
