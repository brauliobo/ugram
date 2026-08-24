<script setup lang="ts">
import {onBeforeUnmount, ref, watch} from 'vue';
import {
  createMicrophoneLevelMeterController,
  type MicrophoneLevelMeterOptions
} from '@/vue/call/microphoneLevelMeterController';

const props = defineProps<{options: MicrophoneLevelMeterOptions}>();
const options = props.options;

const amplitude = ref(0);
const error = ref<string>();
const controller = createMicrophoneLevelMeterController({
  setAmplitude: (value) => amplitude.value = value,
  setError: (value) => error.value = value
});

void controller.start(options.deviceId);

watch(() => options.deviceId, (deviceId) => {
  void controller.start(deviceId);
});

onBeforeUnmount(() => controller.dispose());
</script>

<template lang="pug">
div.microphone-level-meter(data-testid="microphone-level-meter" :style="{height: (options.height ?? 8) + 'px'}" :title="error || undefined")
  div.microphone-level-meter__fill(:style="{width: amplitude * 100 + '%', opacity: error ? '0.3' : '1'}")
</template>
