<script setup vapor>
import {computed} from 'vue';

const props = defineProps({
  ariaLabel: {type: String, required: true},
  labels: {type: Array, required: true},
  modelValue: {type: Number, required: true},
  testId: {type: String, required: false},
  values: {type: Array, required: true}
});
const emit = defineEmits(['update:modelValue']);
const selectedIndex = computed(() => Math.max(0, props.values.indexOf(props.modelValue)));
const progress = computed(() => {
  const maximum = props.values.length - 1;
  return maximum ? selectedIndex.value / maximum * 100 : 0;
});

function select(event) {
  emit('update:modelValue', props.values[Number(event.currentTarget.value)]);
}
</script>

<template lang="pug">
.range-setting-selector.range-steps-selector
  .progress-line
    .progress-line__filled(:style="{width: `${progress}%`}")
    input.progress-line__seek(
      type="range"
      min="0"
      :max="values.length - 1"
      step="1"
      :value="selectedIndex"
      :aria-label="ariaLabel"
      :data-testid="testId"
      @input="select"
    )
    .range-setting-selector-option(
      v-for="(label, index) in labels"
      :key="values[index]"
      :class="{active: index <= selectedIndex, 'is-chosen': index === selectedIndex, 'is-first': index === 0, 'is-last': index === values.length - 1}"
      :style="index === values.length - 1 ? {right: 0} : {left: `${index / (values.length - 1) * 100}%`}"
      aria-hidden="true"
    )
      .range-setting-selector-option-text {{ label }}
</template>
