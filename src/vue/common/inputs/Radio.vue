<script setup>
import {computed, ref} from 'vue';

const props = defineProps({
  modelValue: {type: [String, Number, Boolean], default: undefined},
  checked: {type: Boolean, default: undefined},
  value: {type: [String, Number, Boolean], default: undefined},
  name: {type: String, default: undefined},
  label: {type: String, default: ''},
  subtitle: {type: String, default: ''},
  disabled: {type: Boolean, default: false},
  inputId: {type: String, default: undefined},
  inputTestId: {type: String, default: undefined},
  ariaLabel: {type: String, default: undefined},
  alignRight: {type: Boolean, default: false},
  hideIndicator: {type: Boolean, default: false},
  inputClass: {type: [String, Array, Object], default: undefined}
});

const emit = defineEmits(['update:modelValue', 'change']);

const el = ref(null);
const inputEl = ref(null);

const isChecked = computed(() => {
  if(props.checked !== undefined) {
    return Boolean(props.checked);
  }
  if(props.modelValue !== undefined) {
    return props.modelValue === props.value;
  }
  return false;
});

const resolvedAriaLabel = computed(() => props.ariaLabel || props.label || undefined);

function onChange(event) {
  if(props.disabled) {
    return;
  }
  const nextValue = props.value !== undefined ? props.value : event?.target?.value;
  emit('update:modelValue', nextValue);
  emit('change', nextValue, event);
}

function focus() {
  inputEl.value?.focus?.();
}

defineExpose({
  el,
  get $el() {
    return el.value;
  },
  focus,
  inputEl
});
</script>

<template lang="pug">
label.standard-radio(
  ref="el"
  :class="{'is-checked': isChecked, 'is-disabled': disabled, 'is-right': alignRight}"
)
  input.standard-radio-input(
    ref="inputEl"
    type="radio"
    :id="inputId"
    :name="name"
    :value="value"
    :class="inputClass"
    :checked="isChecked"
    :disabled="disabled"
    :data-testid="inputTestId"
    :aria-label="resolvedAriaLabel"
    @change="onChange"
  )
  span.standard-radio-circle(v-if="!hideIndicator" aria-hidden="true")
    span.standard-radio-dot
  span.standard-radio-content(v-if="label || subtitle")
    span.standard-radio-label(v-if="label") {{ label }}
    span.standard-radio-subtitle(v-if="subtitle") {{ subtitle }}
  slot
</template>

<style scoped>
.standard-radio {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-3);
  max-width: 100%;
  min-width: 0;
  color: var(--ds-text-primary);
  cursor: pointer;
  user-select: none;
  box-sizing: border-box;
}

.standard-radio.is-right {
  flex-direction: row-reverse;
  justify-content: space-between;
  width: 100%;
}

.standard-radio.is-disabled {
  opacity: var(--ds-opacity-disabled);
  cursor: default;
  pointer-events: none;
}

.standard-radio-input {
  position: absolute;
  opacity: 0;
  width: var(--ds-space-px);
  height: var(--ds-space-px);
  margin: 0;
  padding: 0;
  z-index: 0;
  pointer-events: none;
}

.standard-radio-circle {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-space-5);
  height: var(--ds-space-5);
  border: var(--ds-border-width-medium) solid var(--ds-text-secondary);
  border-radius: var(--ds-radius-round);
  background: transparent;
  box-sizing: border-box;
  transition:
    border-color var(--ds-duration-fast) var(--ds-ease-standard),
    box-shadow var(--ds-duration-fast) var(--ds-ease-standard);
}

.standard-radio:hover:not(.is-disabled) .standard-radio-circle {
  border-color: var(--ds-accent-telegram);
}

.standard-radio.is-checked .standard-radio-circle {
  border-color: var(--ds-accent-telegram);
}

.standard-radio-input:focus-visible + .standard-radio-circle {
  box-shadow: var(--ds-ring-accent);
}

.standard-radio-dot {
  width: var(--ds-space-2-5);
  height: var(--ds-space-2-5);
  border-radius: var(--ds-radius-round);
  background: var(--ds-accent-telegram);
  transform: scale(0);
  transition: transform var(--ds-duration-fast) var(--ds-ease-standard);
}

.standard-radio.is-checked .standard-radio-dot {
  transform: scale(1);
}

.standard-radio-content {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-0-5);
  min-width: 0;
  flex: 1 1 auto;
}

.standard-radio-label {
  color: var(--ds-text-primary);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-snug);
}

.standard-radio-subtitle {
  color: var(--ds-text-secondary);
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-tight);
}
</style>
