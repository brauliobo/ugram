<script setup>
import {computed} from 'vue';
import Stack from '@/vue/common/layout/Stack.vue';

const props = defineProps({
  modelValue: {type: String, required: true},
  length: {type: Number, required: true},
  error: {type: Boolean, required: false},
  disabled: {type: Boolean, required: false},
  testId: {type: String, required: false}
});
const emit = defineEmits(['update:modelValue', 'fill']);
const digits = computed(() => Array.from({length: props.length}, (_, index) => props.modelValue[index] || ''));

function onInput(event) {
  const input = event.currentTarget;
  const value = input.value.replace(/\D/g, '').slice(0, props.length);
  input.value = value;
  emit('update:modelValue', value);
  if(value.length === props.length) emit('fill', value);
}
</script>

<template lang="pug">
Stack.two-factor-code-wrap(
  direction="row"
  gap="sm"
  justify="center"
  full-width
  :class="{'is-error': props.error, 'is-disabled': props.disabled}"
  :data-testid="props.testId"
)
  input.two-factor-code-input(
    type="text"
    inputmode="numeric"
    autocomplete="one-time-code"
    pattern="[0-9]*"
    :value="props.modelValue"
    :disabled="props.disabled"
    @input="onInput"
  )
  .two-factor-code-digit(v-for="(digit, index) in digits" :key="index")
    .digit-content.two-factor-code-digit-content(v-if="digit") {{ digit }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;

.two-factor-code-wrap {
  position: relative;
  pointer-events: none;
  container-type: inline-size;
}

.two-factor-code-input {
  display: flex;
  position: absolute;
  inset: 0;
  height: 100%;
  padding: 0;
  color: transparent;
  background: transparent;
  caret-color: transparent;
  border: 0 solid transparent;
  outline: transparent solid 0;
  box-shadow: none;
  line-height: var(--ds-leading-none);
  letter-spacing: var(--ds-tracking-tighter);
  font-family: monospace;
  font-variant-numeric: tabular-nums;
  pointer-events: all;
}

.two-factor-code-wrap.is-disabled .two-factor-code-input {
  pointer-events: none;
}

.two-factor-code-digit {
  width: var(--ds-space-12);
  height: var(--ds-space-12);
  border: var(--ds-border-input-search);
  border-radius: var(--ds-radius-lg);
  display: flex;
  align-items: center;
  justify-content: center;
  transition-property: border-color, opacity;
  transition-duration: var(--ds-duration-xs), var(--ds-duration-slower);
  transition-timing-function: var(--transition-standard-easing);
  flex-shrink: 0;
  position: relative;
  overflow: hidden;
}

.two-factor-code-wrap.is-error .two-factor-code-digit {
  border-color: var(--danger-color);
}

.two-factor-code-wrap.is-disabled .two-factor-code-digit {
  opacity: var(--ds-opacity-soft);
  pointer-events: none;
}

.two-factor-code-digit-content {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

@container (width <= #{bp.$container-compact}) {
  .two-factor-code-digit {
    width: var(--ds-space-10);
    height: var(--ds-space-10);
  }
}
</style>
