<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import StandardRadio from '@/vue/common/StandardRadio.vue';

const props = defineProps({
  kind: {type: String, required: true},
  currentId: {type: String, default: ''},
  onSelection: {type: Function, required: true},
  onStaleCurrentId: {type: Function, required: false}
});
const devices = ref([]);
const selectedId = ref(props.currentId || '');
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
let staleNotified = false;

function t(key) {
  return i18n.t(key);
}

async function refresh() {
  let list = [];
  try {
    list = await navigator.mediaDevices.enumerateDevices();
  } catch(error) {
    list = [];
  }
  const available = list.filter((device) => device.kind === props.kind);
  devices.value = available.filter((device) => device.deviceId && device.deviceId !== 'default');
  if(!staleNotified && selectedId.value && !available.some((device) => device.deviceId === selectedId.value)) {
    staleNotified = true;
    selectedId.value = '';
    props.onStaleCurrentId?.();
    props.onSelection('');
  }
}

function select(id) {
  selectedId.value = id;
  props.onSelection(id);
}

onMounted(() => {
  void refresh();
  navigator.mediaDevices?.addEventListener?.('devicechange', refresh);
  i18n.subscribe(() => {}, lifecycle);
});

onBeforeUnmount(() => {
  navigator.mediaDevices?.removeEventListener?.('devicechange', refresh);
  lifecycle.dispose();
});
</script>

<template lang="pug">
.rtmp-output-popup-content(:data-device-kind="kind" role="radiogroup")
  StandardRadio.rtmp-output-popup-choice(
    :name="`rtmp-output-${kind}`"
    value=""
    :checked="selectedId === ''"
    :label="t('Rtmp.OutputPopup.Default')"
    @change="select('')"
  )
  StandardRadio.rtmp-output-popup-choice(
    v-for="device in devices"
    :key="device.deviceId"
    :name="`rtmp-output-${kind}`"
    :value="device.deviceId"
    :checked="selectedId === device.deviceId"
    :label="device.label || device.deviceId"
    @change="select(device.deviceId)"
  )
</template>
