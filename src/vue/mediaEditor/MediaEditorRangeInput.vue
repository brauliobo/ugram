<script setup>
import {computed} from 'vue';
import {hexaToHsla} from '@helpers/color';
import clamp from '@helpers/number/clamp';
import StandardRange from '@/vue/common/StandardRange.vue';

const props = defineProps({
  color: {type: String, default: undefined},
  label: {type: String, required: true},
  max: {type: Number, required: true},
  min: {type: Number, required: true},
  modelValue: {type: Number, required: true},
  passiveLabel: {type: Boolean, default: false},
  step: {type: Number, default: 1}
});
const emit = defineEmits(['update:modelValue', 'changeFinish']);
let previousValue;

const normalizedValue = computed(() => (props.modelValue - props.min) / (props.max - props.min));
const mappedCenter = computed(() => (0 - props.min) / (props.max - props.min) * 100);
const brightShadow = computed(() => !!props.color && hexaToHsla(props.color).l < 32);
const inputStyle = computed(() => ({
  '--bar-left': props.modelValue >= 0 ? `${Math.max(0, mappedCenter.value)}%` : undefined,
  '--bar-right': props.modelValue < 0 ? `${mappedCenter.value}%` : undefined,
  '--color': props.color,
  '--normalized': normalizedValue.value,
  '--w': `${Math.abs(props.modelValue - Math.max(0, props.min)) / (props.max - props.min) * 100}%`
}));

function onInput(value) {
  if(previousValue === undefined) previousValue = props.modelValue;
  emit('update:modelValue', clamp(Number(value), props.min, props.max));
}
function onChange() {
  emit('changeFinish', previousValue, props.modelValue);
  previousValue = undefined;
}
</script>

<template lang="pug">
.media-editor__range-input(
  :class="{'media-editor__range-input--passive': passiveLabel, 'media-editor__range-input--has-value': !passiveLabel && !!modelValue, 'media-editor__range-input--bright-shadow': brightShadow}"
  :style="inputStyle"
)
  .media-editor__range-input-row
    .media-editor__range-input-label {{ label }}
    output.media-editor__range-input-value {{ modelValue }}
  .media-editor__range-input-wrapper
    StandardRange(
      :aria-label="label"
      :min="min"
      :max="max"
      :step="step"
      :model-value="modelValue"
      @input="onInput"
      @change="onChange"
    )
    .media-editor__range-input-thumb.media-editor__range-input-thumb--shadow
    .media-editor__range-input-progress.media-editor__range-input-progress--shadow
    .media-editor__range-input-progress-background
    .media-editor__range-input-thumb
    .media-editor__range-input-progress
</template>
