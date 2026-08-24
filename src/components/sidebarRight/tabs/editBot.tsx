import {onCleanup, onMount} from 'solid-js';
import {mountVue, type VueMountHandle} from '@/vue';
import EditBotTab from '@components/vueTabs/EditBotTab.vue';
import type {EditBotTabBridge} from '@components/vueTabs/editBotModel';
import {useSuperTab} from '@components/solidJsTabs/superTabProvider';
import type {AppEditBotTab} from '@components/solidJsTabs/tabs';

/**
 * Solid compatibility boundary for the unchanged AppEditBotTab registry.
 * The Edit Bot surface and its lifecycle are owned by Vue.
 */
const EditBot = () => {
  const [tab] = useSuperTab<typeof AppEditBotTab>();
  let host!: HTMLDivElement;
  let mountHandle: VueMountHandle | undefined;

  onMount(() => {
    mountHandle = mountVue({
      component: EditBotTab,
      target: host,
      props: {
        tab: tab as unknown as EditBotTabBridge,
        payload: {
          peerId: tab.payload,
          bioMaxLength: tab.managers.apiManager.getLimit('bio')
        },
        managers: {
          appUsersManager: tab.managers.appUsersManager,
          appProfileManager: tab.managers.appProfileManager,
          appCommunitiesManager: tab.managers.appCommunitiesManager
        }
      }
    });
  });

  onCleanup(() => mountHandle?.unmount());

  return <div ref={(element) => host = element} />;
};

export default EditBot;
