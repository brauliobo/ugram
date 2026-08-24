import { onCleanup, onMount } from 'solid-js';
import { mountVue } from '@/vue';
import StorageQuotaVue from '@components/vueTabs/StorageQuota.vue';
/**
 * Solid compatibility boundary for the legacy Data and Storage tab.
 * The quota UI and lifecycle live in the Vue component.
 */
export const StorageQuota = (props) => {
    let host;
    let mountHandle;
    onMount(() => {
        mountHandle = mountVue({
            component: StorageQuotaVue,
            target: host,
            props: { controlsRef: props.controlsRef }
        });
    });
    onCleanup(() => mountHandle === null || mountHandle === void 0 ? void 0 : mountHandle.unmount());
    return <div ref={(element) => host = element}/>;
};
