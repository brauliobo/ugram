<script setup>
import {hexToRgb} from '@helpers/color';

defineProps({
  label: {type: String, required: true},
  modelValue: {type: String, required: true},
  swatches: {type: Array, required: true}
});
const emit = defineEmits(['update:modelValue']);
</script>

<template lang="pug">
.media-editor__color-picker(:aria-label="label" role="group")
  .media-editor__color-picker-swatches
    button.media-editor__color-picker-swatch(
      v-for="color in swatches"
      :key="color"
      type="button"
      :aria-label="color"
      :aria-pressed="modelValue === color ? 'true' : 'false'"
      :class="{'media-editor__color-picker-swatch--active': modelValue === color}"
      :style="{'--color-rgb': hexToRgb(color).join(' ')}"
      @click="emit('update:modelValue', color)"
    )
      .media-editor__color-picker-swatch-color
    label.media-editor__color-picker-swatch.media-editor__color-picker-swatch--gradient(
      :class="{'media-editor__color-picker-swatch--active': !swatches.includes(modelValue)}"
      :aria-label="label"
    )
      .media-editor__color-picker-swatch-color
      input.media-editor__native-color-input(
        type="color"
        :aria-label="label"
        :value="modelValue"
        @input="emit('update:modelValue', $event.currentTarget.value)"
      )
</template>
