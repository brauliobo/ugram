<script setup vapor>
import {computed} from 'vue';
import {getIconContent} from '@components/icon';
import {
  INTERFACE_SCALE_DEFAULT,
  INTERFACE_SCALE_MAX,
  INTERFACE_SCALE_MIN,
  INTERFACE_SCALE_STEP,
  clampInterfaceScale,
  getInterfaceScaleProgress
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
const scaleProgress = computed(() => getInterfaceScaleProgress(currentScale.value));

function onToggleDefaultScale(event) {
  const checked = !!event.currentTarget.checked;
  props.setSetting(['defaultInterfaceScale'], checked);
  if(checked) {
    props.setSetting(['interfaceScale'], INTERFACE_SCALE_DEFAULT);
  }
}

function onScaleInput(event) {
  const nextScale = clampInterfaceScale(event.currentTarget.valueAsNumber);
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
        .checkbox-field.checkbox-field-toggle
          input.checkbox-field-input(
            type="checkbox"
            :data-testid="toggleTestId"
            :checked="isDefaultScale"
            :aria-label="t('Settings.DefaultInterfaceScale')"
            @change="onToggleDefaultScale"
          )
          .checkbox-toggle
            .checkbox-toggle-circle
    span.row-icon.tgico.eye {{ getIconContent('eye') }}
  .range-setting-selector.interface-scale-slider-wrap
    .range-setting-selector-details
      .range-setting-selector-name {{ t('Settings.InterfaceScale') }}
      .range-setting-selector-value {{ currentScale + '%' }}
    .progress-line
      .progress-line__filled(:style="{width: scaleProgress + '%'}")
      input.progress-line__seek(
        type="range"
        :min="INTERFACE_SCALE_MIN"
        :max="INTERFACE_SCALE_MAX"
        :step="INTERFACE_SCALE_STEP"
        :value="currentScale"
        :data-testid="sliderTestId"
        :aria-label="t('Settings.InterfaceScale')"
        @input="onScaleInput"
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
