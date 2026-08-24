import {Component, onCleanup, onMount} from 'solid-js';
import {mountVue, type VueMountHandle} from '@/vue';
import GroupPermissionsTab from '@components/vueTabs/GroupPermissionsTab.vue';
import type {GroupPermissionsTabBridge} from '@components/vueTabs/groupPermissionsModel';
import {useSuperTab} from '@components/solidJsTabs/superTabProvider';
import type {AppGroupPermissionsTab} from '@components/solidJsTabs/tabs';

// Compatibility adapter for the legacy scaffold. New user-facing opens use
// openGroupPermissionsTab; this keeps the existing tab export Vue-backed.
const GroupPermissions: Component = () => {
  const [tab] = useSuperTab<typeof AppGroupPermissionsTab>();
  let host!: HTMLDivElement;
  let mount: VueMountHandle | undefined;

  onMount(() => {
    const bridge: GroupPermissionsTabBridge = {
      header: tab.header,
      close: () => tab.close(),
      setConfirmationGuard: (guard) => {
        tab.isConfirmationNeededOnClose = guard as typeof tab.isConfirmationNeededOnClose;
      },
      container: tab.container,
      content: tab.content,
      scrollable: tab.scrollable,
      middleware: tab.middlewareHelper.get(),
      listenerSetter: tab.listenerSetter,
      slider: tab.slider,
      managers: tab.managers
    };
    mount = mountVue({
      component: GroupPermissionsTab,
      target: host,
      props: {
        tab: bridge,
        payload: tab.payload,
        managers: {
          appChatsManager: tab.managers.appChatsManager,
          appProfileManager: tab.managers.appProfileManager,
          getAppConfig: () => tab.managers.apiManager.getConfig()
        }
      }
    });
  });

  onCleanup(() => {
    mount?.unmount();
    tab.isConfirmationNeededOnClose = undefined;
  });

  return <div ref={host} class="group-permissions-vue-compat" />;
};

export default GroupPermissions;
