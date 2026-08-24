import {onCleanup, onMount, type Component} from 'solid-js';
import {mountVue, type VueMountHandle} from '@/vue';
import rootScope from '@lib/rootScope';
import {useSuperTab} from '@components/solidJsTabs/superTabProvider';
import type {AppGroupStickersTab} from '@components/solidJsTabs/tabs';
import type {
  GroupStickersManagers,
  GroupStickersPayload,
  GroupStickersTabBridge
} from '@components/vueTabs/groupStickersModel';

type GroupStickersVueProps = {
  tab: GroupStickersTabBridge,
  payload: GroupStickersPayload,
  managers: GroupStickersManagers,
  eventSource: typeof rootScope
};

const GroupStickersTab: Component = () => {
  const [tab] = useSuperTab<typeof AppGroupStickersTab>();
  let mountHandle: VueMountHandle | undefined;
  let host!: HTMLDivElement;
  let isAlive = true;

  onMount(() => {
    void import('@components/vueTabs/GroupStickersTab.vue').then(({default: component}) => {
      if(!isAlive) return;

      const vueTab: GroupStickersTabBridge = {
        header: tab.header,
        title: tab.title,
        container: tab.container,
        middleware: tab.middlewareHelper.get(),
        slider: tab.slider,
        close: () => tab.close(),
        setConfirmationGuard: (guard) => {
          tab.isConfirmationNeededOnClose = guard as typeof tab.isConfirmationNeededOnClose;
        },
        managers: tab.managers
      };

      mountHandle = mountVue<GroupStickersVueProps>({
        component,
        target: host,
        props: {
          tab: vueTab,
          payload: tab.payload,
          eventSource: rootScope,
          managers: {
            appChatsManager: tab.managers.appChatsManager,
            appProfileManager: tab.managers.appProfileManager,
            appStickersManager: tab.managers.appStickersManager,
            getAppConfig: () => tab.managers.apiManager.getAppConfig()
          }
        }
      });
    }).catch((error) => {
      if(isAlive) console.error('group stickers Vue boundary error', error);
    });
  });

  onCleanup(() => {
    isAlive = false;
    mountHandle?.unmount();
    mountHandle = undefined;
  });

  return <div ref={host} class="group-stickers-vue-boundary" />;
};

export default GroupStickersTab;
