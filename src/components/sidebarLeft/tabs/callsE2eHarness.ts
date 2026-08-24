import {getMiddleware, type Middleware} from '@helpers/middleware';
import {mountVue, type VueMountHandle} from '@/vue';
import CallsTab from '@components/sidebarLeft/tabs/calls.vue';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type ListenerSetter from '@helpers/listenerSetter';
import type Scrollable from '@components/scrollable';
import type {AppManagers} from '@lib/managers';
import type {Message} from '@layer';

type CallsTabE2EBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  title: HTMLElement,
  listenerSetter: ListenerSetter,
  middleware: Middleware,
  managers: AppManagers,
  scrollable: Scrollable
};

export function mountCallsTabE2E() {
  const middleware = getMiddleware();
  const host = document.createElement('div');
  host.className = 'calls-tab-e2e-host';
  const target = document.createElement('div');
  host.append(target);
  document.body.append(host);

  let mount: VueMountHandle | undefined;
  const bridge: CallsTabE2EBridge = {
    header: document.createElement('div'),
    close: () => true,
    setConfirmationGuard: () => {},
    container: document.createElement('div'),
    content: document.createElement('div'),
    title: document.createElement('div'),
    listenerSetter: undefined,
    middleware: middleware.get() as Middleware,
    managers: {
      appCallsManager: {
        getCallHistory: async() => ({messages: [] as Message[], isEnd: true})
      }
    } as any,
    scrollable: {onScrolledBottom: undefined} as any
  };

  mount = mountVue({
    component: CallsTab,
    target,
    props: {tab: bridge}
  });

  const state = {
    destroy: () => {
      mount?.unmount();
      mount = undefined;
      middleware.destroy();
      host.remove();
    }
  };
  (window as any).__callsTabVueE2E = state;
  return state;
}
