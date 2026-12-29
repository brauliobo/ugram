<script setup>
import {computed} from 'vue';
import clamp from '@helpers/number/clamp';
import StandardRange from '@/vue/common/StandardRange.vue';

const props = defineProps({
  label: {type: String, required: true},
  modelValue: {type: null, required: true},
  steps: {type: Array, required: true}
});
const emit = defineEmits(['update:modelValue']);
const stepIndex = computed(() => props.steps.findIndex(step => step.value === props.modelValue));
const selectedStep = computed(() => props.steps[stepIndex.value]);

function onInput(value) {
  const index = Math.round(clamp(Number(value), 0, props.steps.length - 1));
  emit('update:modelValue', props.steps[index].value);
}
</script>

<template lang="pug">
.media-editor__step-input
  .media-editor__range-input-row
    .media-editor__range-input-label {{ label }}
    output.media-editor__range-input-value {{ selectedStep.label }}
  .media-editor__step-input-wrapper
    StandardRange(
      :aria-label="label"
      :min="0"
      :max="steps.length - 1"
      :step="1"
      :model-value="stepIndex"
      @input="onInput"
    )
    template(v-for="(step, index) in steps" :key="index")
      .media-editor__step-input-separator(
        v-if="index"
        :class="{'media-editor__step-input-separator--active': index <= stepIndex}"
      )
      .media-editor__step-input-dot(
        :class="{'media-editor__step-input-dot--active': index <= stepIndex, 'media-editor__step-input-dot--selected': index === stepIndex}"
      )
</template>
