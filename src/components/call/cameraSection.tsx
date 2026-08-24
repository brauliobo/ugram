import {onCleanup, onMount} from 'solid-js';
import {mountVue, type VueMountHandle} from '@/vue';
import CallCameraSectionVue from '@/vue/call/CallCameraSection.vue';

// Compatibility boundary for the remaining Solid Speakers-and-Camera caller.
// The camera section DOM, media lifecycle, and device switching live in Vue;
// this wrapper only provides a dedicated host and owns the Vue app lifetime.
export default function CallCameraSection() {
  let host!: HTMLDivElement;
  let mountHandle: VueMountHandle | undefined;

  onMount(() => {
    mountHandle = mountVue({
      component: CallCameraSectionVue,
      target: host
    });
  });

  onCleanup(() => mountHandle?.unmount());

  return <div ref={(element) => host = element} class="call-camera-section-host" />;
}
