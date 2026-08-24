import AuthFlowHost from '@/vue/auth/AuthFlowHost.vue';
import {mountVue} from '@/vue/bootstrap';
import {authStateToCardSpec, getAuthTestCardSpec} from '@/vue/auth/authState';
import type {MountAuthFlowState} from '@/vue/auth/authState';
import {navigateAuth} from '@/pages/authFlow';

let activeDispose: (() => void) | null = (import.meta.hot?.data as any)?.activeDispose ?? null;

export type {MountAuthFlowState};
export {authStateToCardSpec};

export function mountAuthFlow(authState: MountAuthFlowState): () => void {
  activeDispose?.();

  const initialCard = getAuthTestCardSpec(authStateToCardSpec(authState));
  navigateAuth(initialCard);

  const root = document.createElement('div');
  root.id = 'auth-flow-root';
  root.style.display = 'contents';
  document.body.appendChild(root);

  const handle = mountVue({
    component: AuthFlowHost,
    target: root,
    props: {initialCard}
  });

  activeDispose = () => {
    handle.unmount();
    root.remove();
    activeDispose = null;
    if(import.meta.hot) (import.meta.hot.data as any).activeDispose = null;
  };

  if(import.meta.hot) (import.meta.hot.data as any).activeDispose = activeDispose;
  return activeDispose;
}

export function disposeActiveAuthFlow(): void {
  activeDispose?.();
}

if(import.meta.hot) import.meta.hot.accept();
