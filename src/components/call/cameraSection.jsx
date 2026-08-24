import { onCleanup, onMount } from 'solid-js';
import { mountVue } from '@/vue';
import CallCameraSectionVue from '@/vue/call/CallCameraSection.vue';
// Compatibility boundary for the remaining Solid Speakers-and-Camera caller.
// The camera section DOM, media lifecycle, and device switching live in Vue;
// this wrapper only provides a dedicated host and owns the Vue app lifetime.
export default function CallCameraSection() {
    let host;
    let mountHandle;
    onMount(() => {
        mountHandle = mountVue({
            component: CallCameraSectionVue,
            target: host
        });
    });
    onCleanup(() => mountHandle === null || mountHandle === void 0 ? void 0 : mountHandle.unmount());
    return <div ref={(element) => host = element} class="call-camera-section-host"/>;
}
