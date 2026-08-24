<script setup lang="ts">
import {onBeforeUnmount, ref, watch} from 'vue';
import {createMicrophoneLevelMeterController} from '@/vue/call/microphoneLevelMeterController';

const props = withDefaults(defineProps<{
  deviceId?: string,
  height?: number
}>(), {
  height: 8
});

const amplitude = ref(0);
const error = ref<string>();
const controller = createMicrophoneLevelMeterController({
  setAmplitude: (value) => amplitude.value = value,
  setError: (value) => error.value = value
});

void controller.start(props.deviceId);

watch(() => props.deviceId, (deviceId) => {
  void controller.start(deviceId);
});

onBeforeUnmount(() => controller.dispose());
</script>

<template lang="pug">
div.microphone-level-meter(data-testid="microphone-level-meter" :style="{height: height + 'px'}" :title="error || undefined")
  div.microphone-level-meter__fill(:style="{width: amplitude * 100 + '%', opacity: error ? '0.3' : '1'}")
</template>
