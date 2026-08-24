import {onCleanup, onMount, type Component} from 'solid-js';
import {mountVue, type VueMountHandle} from '@/vue';
import rootScope from '@lib/rootScope';
import {useSuperTab} from '@components/solidJsTabs/superTabProvider';
import type {AppUserPermissionsTab} from '@components/solidJsTabs/tabs';
import type {
  UserPermissionsManagers,
  UserPermissionsPayload,
  UserPermissionsTabBridge
} from '@components/vueTabs/userPermissionsModel';

type UserPermissionsVueProps = {
  tab: UserPermissionsTabBridge,
  payload: UserPermissionsPayload,
  managers: UserPermissionsManagers,
  myId?: PeerId
};

const UserPermissions: Component = () => {
  const [tab] = useSuperTab<typeof AppUserPermissionsTab>();
  let mountHandle: VueMountHandle | undefined;
  let host!: HTMLDivElement;
  let isAlive = true;

  onMount(() => {
    void import('@components/vueTabs/UserPermissionsTab.vue').then(({default: component}) => {
      if(!isAlive) return;

      const vueTab: UserPermissionsTabBridge = {
        header: tab.header,
        title: tab.title,
        container: tab.container,
        content: tab.content,
        middleware: tab.middlewareHelper.get(),
        listenerSetter: tab.listenerSetter,
        slider: tab.slider,
        close: () => tab.close(),
        setConfirmationGuard: (guard) => {
          tab.isConfirmationNeededOnClose = guard as typeof tab.isConfirmationNeededOnClose;
        },
        managers: tab.managers
      };

      mountHandle = mountVue<UserPermissionsVueProps>({
        component,
        target: host,
        props: {
          tab: vueTab,
          payload: tab.payload as UserPermissionsPayload,
          managers: tab.managers as unknown as UserPermissionsManagers,
          myId: rootScope.myId
        }
      });
    }).catch((error) => {
      if(isAlive) console.error('user permissions Vue boundary error', error);
    });
  });

  onCleanup(() => {
    isAlive = false;
    mountHandle?.unmount();
    mountHandle = undefined;
  });

  return <div ref={host} class="user-permissions-vue-boundary" />;
};

export default UserPermissions;
