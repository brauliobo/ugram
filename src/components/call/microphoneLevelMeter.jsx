import { createEffect, onCleanup, onMount } from 'solid-js';
import { reactive } from 'vue';
import { mountVue } from '@/vue/bootstrap';
import MicrophoneLevelMeterVue from '@/vue/call/MicrophoneLevelMeter.vue';
// Compatibility boundary for the remaining Solid in-call settings popup.
// The meter DOM and reactive state live in the Vue SFC; this wrapper only
// forwards Solid props and owns the Vue app lifetime.
export default function MicrophoneLevelMeter(props) {
    const options = reactive({
        deviceId: props.deviceId,
        height: props.height
    });
    let host;
    let mountHandle;
    createEffect(() => {
        options.deviceId = props.deviceId;
        options.height = props.height;
    });
    onMount(() => {
        mountHandle = mountVue({
            component: MicrophoneLevelMeterVue,
            target: host,
            props: { options }
        });
        onCleanup(() => mountHandle === null || mountHandle === void 0 ? void 0 : mountHandle.unmount());
    });
    return <div ref={(element) => host = element} class="microphone-level-meter-host"/>;
}
