import appNavigationController from '@components/appNavigationController';
import {mountVueRegion, VueRegionMode} from '@/vue/bootstrap';

let activeDispose = import.meta.hot?.data?.activeDispose ?? null;
let mountToken = 0;

export async function mountAuthFlow(authState) {
  const token = ++mountToken;
  activeDispose?.();
  appNavigationController.syncRoute?.({resource: 'auth'}, {replace: true});
  const {default: AuthFlowHost} = await import('@/vue/auth/AuthFlowHost.vue');
  if(token !== mountToken) {
    return;
  }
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
  ++mountToken;
  activeDispose?.();
}

if(import.meta.hot) {
  import.meta.hot.accept();
}
