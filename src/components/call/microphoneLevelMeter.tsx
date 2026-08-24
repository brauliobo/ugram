import {createEffect, onCleanup, onMount} from 'solid-js';
import {reactive} from 'vue';
import {mountVue, type VueMountHandle} from '@/vue/bootstrap';
import MicrophoneLevelMeterVue from '@/vue/call/MicrophoneLevelMeter.vue';

export type MicrophoneLevelMeterProps = {
  deviceId?: string,
  height?: number
};

// Compatibility boundary for the remaining Solid in-call settings popup.
// The meter DOM and reactive state live in the Vue SFC; this wrapper only
// forwards Solid props and owns the Vue app lifetime.
export default function MicrophoneLevelMeter(props: MicrophoneLevelMeterProps) {
  const vueProps = reactive<MicrophoneLevelMeterProps>({
    deviceId: props.deviceId,
    height: props.height
  });
  let host: HTMLDivElement;
  let mountHandle: VueMountHandle | undefined;

  createEffect(() => {
    vueProps.deviceId = props.deviceId;
    vueProps.height = props.height;
  });

  onMount(() => {
    mountHandle = mountVue({
      component: MicrophoneLevelMeterVue,
      target: host,
      props: vueProps
    });
    onCleanup(() => mountHandle?.unmount());
  });

  return <div ref={(element) => host = element} class="microphone-level-meter-host" />;
}
