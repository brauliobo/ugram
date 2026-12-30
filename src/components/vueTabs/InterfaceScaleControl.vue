<script setup>
import {computed} from 'vue';
import Icon from '@/vue/common/display/Icon.vue';
import Range from '@/vue/common/inputs/Range.vue';
import Switch from '@/vue/common/inputs/Switch.vue';
import {
  INTERFACE_SCALE_DEFAULT,
  INTERFACE_SCALE_MAX,
  INTERFACE_SCALE_MIN,
  INTERFACE_SCALE_STEP,
  clampInterfaceScale
} from '@helpers/interfaceAppearance';

const props = defineProps({
  settings: {type: Object, required: true},
  setSetting: {type: Function, required: true},
  t: {type: Function, required: true},
  toggleTestId: {type: String, default: 'settings-default-interface-scale'},
  sliderTestId: {type: String, default: 'settings-interface-scale-slider'}
});

const isDefaultScale = computed(() => props.settings?.defaultInterfaceScale !== false);
const currentScale = computed(() => isDefaultScale.value ?
  INTERFACE_SCALE_DEFAULT :
  clampInterfaceScale(props.settings?.interfaceScale));

function onToggleDefaultScale(checked) {
  const next = !!checked;
  props.setSetting(['defaultInterfaceScale'], next);
  if(next) {
    props.setSetting(['interfaceScale'], INTERFACE_SCALE_DEFAULT);
  }
}

function onScaleChange(nextValue) {
  const nextScale = clampInterfaceScale(nextValue);
  if(isDefaultScale.value) {
    props.setSetting(['defaultInterfaceScale'], false);
  }
  props.setSetting(['interfaceScale'], nextScale);
}
</script>

<template lang="pug">
.interface-scale-control
  label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect
    .row-title-row.row-row
      .row-title {{ t('Settings.DefaultInterfaceScale') }}
      .row-title.row-title-right
        Switch(
          :model-value="isDefaultScale"
          :input-test-id="toggleTestId"
          :aria-label="t('Settings.DefaultInterfaceScale')"
          @update:model-value="onToggleDefaultScale"
        )
    Icon.row-icon(name="eye")
  .range-setting-selector.interface-scale-slider-wrap
    .range-setting-selector-details
      .range-setting-selector-name {{ t('Settings.InterfaceScale') }}
      .range-setting-selector-value {{ currentScale + '%' }}
    Range(
      :model-value="currentScale"
      :min="INTERFACE_SCALE_MIN"
      :max="INTERFACE_SCALE_MAX"
      :step="INTERFACE_SCALE_STEP"
      :input-test-id="sliderTestId"
      :aria-label="t('Settings.InterfaceScale')"
      :aria-valuetext="currentScale + '%'"
      @update:model-value="onScaleChange"
    )
</template>

<style scoped>
.interface-scale-control .row.row-with-padding.row-with-icon {
  padding-inline-start: var(--ds-space-16);
}

.interface-scale-slider-wrap {
  padding-inline: var(--ds-space-4);
  padding-block: var(--ds-space-2) var(--ds-space-3);
}
</style>
