import {createEffect, onCleanup, onMount} from 'solid-js';
import {reactive} from 'vue';
import {mountVue, type VueMountHandle} from '@/vue/bootstrap';
import MicrophoneLevelMeterVue from '@/vue/call/MicrophoneLevelMeter.vue';
import type {MicrophoneLevelMeterOptions} from '@/vue/call/microphoneLevelMeterController';

export type MicrophoneLevelMeterProps = MicrophoneLevelMeterOptions;

// Compatibility boundary for the remaining Solid in-call settings popup.
// The meter DOM and reactive state live in the Vue SFC; this wrapper only
// forwards Solid props and owns the Vue app lifetime.
export default function MicrophoneLevelMeter(props: MicrophoneLevelMeterProps) {
  const options = reactive<MicrophoneLevelMeterOptions>({
    deviceId: props.deviceId,
    height: props.height
  });
  let host: HTMLDivElement;
  let mountHandle: VueMountHandle | undefined;

  createEffect(() => {
    options.deviceId = props.deviceId;
    options.height = props.height;
  });

  onMount(() => {
    mountHandle = mountVue({
      component: MicrophoneLevelMeterVue,
      target: host,
      props: {options}
    });
    onCleanup(() => mountHandle?.unmount());
  });

  return <div ref={(element) => host = element} class="microphone-level-meter-host" />;
}
