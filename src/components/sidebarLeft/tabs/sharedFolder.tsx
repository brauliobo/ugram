import {Component, onCleanup, onMount} from 'solid-js';
import {mountVue, type VueMountHandle} from '@/vue';
import {useSuperTab} from '@components/solidJsTabs/superTabProvider';
import type {AppSharedFolderTab} from '@components/solidJsTabs/tabs';
import SharedFolderTab from '@components/vueTabs/SharedFolderTab.vue';
import {createSharedFolderLegacyBridge} from '@components/vueTabs/sharedFolderBridge';
import {
  createSharedFolderTabProps,
  type SharedFolderManagers,
  type SharedFolderPayload,
  type SharedFolderTabBridge
} from '@components/vueTabs/sharedFolderModel';

const SharedFolder: Component = () => {
  const [tab] = useSuperTab<typeof AppSharedFolderTab>();
  let mountHandle: VueMountHandle;

  onMount(() => {
    const host = document.createElement('div');
    host.className = 'vue-tab-host';
    host.dataset.vueTabHost = 'true';

    const bridgeTab: SharedFolderTabBridge = {
      header: tab.header,
      close: () => tab.close(),
      setConfirmationGuard: (guard) => {
        tab.isConfirmationNeededOnClose = guard as typeof tab.isConfirmationNeededOnClose;
      },
      container: tab.container,
      content: tab.content,
      title: tab.title,
      listenerSetter: tab.listenerSetter,
      middleware: tab.middlewareHelper.get(),
      managers: tab.managers,
      scrollable: tab.scrollable
    };

    mountHandle = mountVue({
      component: SharedFolderTab,
      target: host,
      props: createSharedFolderTabProps({
        tab: bridgeTab,
        payload: tab.payload as SharedFolderPayload,
        managers: tab.managers as unknown as SharedFolderManagers,
        bridge: createSharedFolderLegacyBridge({tab: bridgeTab, managers: tab.managers as unknown as SharedFolderManagers}),
        onDelete: () => tab.eventListener.dispatchEvent('delete'),
        onEdit: (chatlistInvite) => tab.eventListener.dispatchEvent('edit', chatlistInvite)
      })
    });
    tab.scrollable.append(host);
  });

  onCleanup(() => mountHandle?.unmount());
  return null;
};

export default SharedFolder;
