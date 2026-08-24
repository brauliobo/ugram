import {onCleanup, onMount} from 'solid-js';
import {mountVue} from '@/vue';
import StorageQuotaVue from '@components/vueTabs/StorageQuota.vue';
import type {StorageQuotaControls} from '@components/vueTabs/storageQuotaModel';

export type {StorageQuotaControls} from '@components/vueTabs/storageQuotaModel';

type Props = {
  controlsRef: (controls: StorageQuotaControls) => void
};

/**
 * Solid compatibility boundary for the legacy Data and Storage tab.
 * The quota UI and lifecycle live in the Vue component.
 */
export const StorageQuota = (props: Props) => {
  let host!: HTMLDivElement;
  let mountHandle: ReturnType<typeof mountVue> | undefined;

  onMount(() => {
    mountHandle = mountVue({
      component: StorageQuotaVue,
      target: host,
      props: {controlsRef: props.controlsRef}
    });
  });

  onCleanup(() => mountHandle?.unmount());

  return <div ref={(element) => host = element} />;
};
