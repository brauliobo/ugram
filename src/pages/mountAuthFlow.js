import appNavigationController from '@components/appNavigationController';
import AuthFlowHost from '@/vue/auth/AuthFlowHost.vue';
import {mountVueRegion, VueRegionMode} from '@/vue/bootstrap';

let activeDispose = import.meta.hot?.data?.activeDispose ?? null;

export function mountAuthFlow(authState) {
  activeDispose?.();
  appNavigationController.syncRoute?.({resource: 'auth'}, {replace: true});
  const root = document.createElement('div');
  root.id = 'auth-flow-root';
  root.style.display = 'contents';
  document.body.appendChild(root);
  const handle = mountVueRegion({
    component: AuthFlowHost,
    target: root,
    props: {initialAuthState: authState},
    mode: VueRegionMode.PURE_VAPOR
  });
  activeDispose = () => {
    handle.unmount();
    root.remove();
    activeDispose = null;
    if(import.meta.hot) {
      import.meta.hot.data.activeDispose = null;
    }
  };
  if(import.meta.hot) {
    import.meta.hot.data.activeDispose = activeDispose;
  }
  return activeDispose;
}

export function disposeActiveAuthFlow() {
  activeDispose?.();
}

if(import.meta.hot) {
  import.meta.hot.accept();
}
