<script setup>
import {computed, ref, shallowRef} from 'vue';
import backend from '@backend';
import {toastNew} from '@components/toast';
import {formatAutoDownloadSize} from '@components/vueTabs/dataStorageModel';
import Row from '@/vue/common/layout/Row.vue';
import Select from '@/vue/common/inputs/Select.vue';

const props = defineProps({
  settings: {type: Object, required: true},
  t: {type: Function, required: true}
});
const emit = defineEmits(['apply']);
const presets = shallowRef();
const selected = ref('medium');
const busy = ref(false);
const options = computed(() => [
  {value: 'low', label: props.t('AutoDownloadLow')},
  {value: 'medium', label: props.t('AutoDownloadMedium')},
  {value: 'high', label: props.t('AutoDownloadHigh')}
]);
const summary = computed(() => {
  if(!presets.value) return props.t(busy.value ? 'Loading' : 'Error.AnError');
  const preset = presets.value[selected.value];
  if(backend.model.privacy.isAutoDownloadDisabled(preset)) return props.t('AutoDownloadOff');
  const limits = backend.model.privacy.autoDownloadLimits(preset);
  return [
    ['AutoDownloadPhotos', limits.photoSize],
    ['AutoDownloadVideos', limits.videoSize],
    ['AutoDownloadFiles', limits.fileSize]
  ].map(([key, size]) => props.t(key) + ' ' + formatAutoDownloadSize(Number(size))).join(' · ');
});

async function sync(save) {
  busy.value = true;
  try {
    if(save) {
      await backend.files.saveDownloadPreset(selected.value, props.settings);
      toastNew({langPackKey: 'AutoDownloadPresetSaved'});
    }
    presets.value = await backend.files.getDownloadPresets();
  } catch{
    toastNew({langPackKey: 'Error.AnError'});
  } finally {
    busy.value = false;
  }
}
void sync(false);
</script>

<template lang="pug">
Row(:title="t('AutoDownloadPreset')" :subtitle="summary" test-id="download-preset")
  template(#trailing)
    Select(v-model="selected" :options="options" :disabled="busy" :aria-label="t('AutoDownloadPreset')" select-test-id="download-preset-select" compact variant="inline")
Row(clickable :title="t('AutoDownloadPresetUse')" test-id="download-preset-apply" :disabled="busy || !presets" @click="emit('apply', presets[selected])")
Row(clickable :title="t('AutoDownloadPresetSave')" test-id="download-preset-save" :disabled="busy || !presets" @click="sync(true)")
</template>
