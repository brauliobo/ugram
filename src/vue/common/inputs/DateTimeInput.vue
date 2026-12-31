<script setup>
import {computed, ref} from 'vue';
import {getIconContent} from '@components/icon';

const props = defineProps({
  modelValue: {type: String, default: ''},
  type: {type: String, default: 'date'},
  label: {type: String, default: ''},
  placeholder: {type: String, default: ''},
  min: {type: String, default: undefined},
  max: {type: String, default: undefined},
  step: {type: [Number, String], default: undefined},
  disabled: {type: Boolean, default: false},
  clearable: {type: Boolean, default: false},
  clearLabel: {type: String, default: 'Clear'},
  inputId: {type: String, default: undefined},
  name: {type: String, default: undefined},
  inputTestId: {type: String, default: undefined},
  clearTestId: {type: String, default: undefined},
  ariaLabel: {type: String, default: undefined},
  inputClass: {type: [String, Array, Object], default: undefined}
});

const emit = defineEmits(['update:modelValue', 'input', 'change', 'clear', 'focus', 'blur']);

const el = ref(null);
const inputEl = ref(null);
const calendarIcon = getIconContent('calendar');
const clockIcon = getIconContent('clock');
const closeIcon = getIconContent('close');

const iconGlyph = computed(() => (props.type === 'time' ? clockIcon : calendarIcon));
const hasValue = computed(() => String(props.modelValue || '').length > 0);
const resolvedAriaLabel = computed(() => props.ariaLabel || props.label || props.placeholder || undefined);

function onInput(event) {
  const value = event?.target?.value ?? '';
  emit('update:modelValue', value);
  emit('input', value, event);
}

function onChange(event) {
  const value = event?.target?.value ?? '';
  emit('update:modelValue', value);
  emit('change', value, event);
}

function onClear() {
  if(props.disabled) {
    return;
  }
  emit('update:modelValue', '');
  emit('input', '');
  emit('change', '');
  emit('clear');
  inputEl.value?.focus?.();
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
.standard-datetime-wrap(ref="el" :class="{'is-disabled': disabled}")
  label.standard-datetime-label(
    v-if="label"
    :for="inputId"
  ) {{ label }}
  .standard-datetime(:class="{'is-disabled': disabled, 'has-value': hasValue}")
    span.standard-datetime-icon.ds-inline-icon.tgico(aria-hidden="true") {{ iconGlyph }}
    input.standard-datetime-field(
      ref="inputEl"
      :type="type"
      :id="inputId"
      :name="name"
      :class="inputClass"
      :value="modelValue"
      :min="min"
      :max="max"
      :step="step"
      :placeholder="placeholder"
      :disabled="disabled"
      :data-testid="inputTestId"
      :aria-label="resolvedAriaLabel"
      @input="onInput"
      @change="onChange"
      @focus="emit('focus', $event)"
      @blur="emit('blur', $event)"
    )
    button.standard-datetime-clear(
      v-if="clearable && hasValue && !disabled"
      type="button"
      :aria-label="clearLabel"
      :data-testid="clearTestId"
      @click="onClear"
    )
      span.ds-inline-icon.tgico(aria-hidden="true") {{ closeIcon }}
</template>

<style scoped>
.standard-datetime-wrap {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-1);
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}

.standard-datetime-label {
  display: block;
  color: var(--ds-text-secondary);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-tight);
}

.standard-datetime {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
  width: 100%;
  min-height: var(--ds-bar-height);
  padding: 0 var(--ds-space-3);
  border: var(--ds-border-subtle-line);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-subtle);
  color: var(--ds-text-primary);
  box-sizing: border-box;
  transition:
    border-color var(--ds-duration-fast) var(--ds-ease-standard),
    background-color var(--ds-duration-fast) var(--ds-ease-standard),
    box-shadow var(--ds-duration-fast) var(--ds-ease-standard);
}

.standard-datetime:focus-within {
  border-color: var(--ds-border-accent-strong);
  background: var(--ds-surface-elevated);
  box-shadow: var(--ds-ring-accent);
}

.standard-datetime.is-disabled {
  opacity: var(--ds-opacity-disabled);
  pointer-events: none;
}

.standard-datetime-icon {
  font-size: var(--ds-text-xl);
  color: var(--ds-text-secondary);
  pointer-events: none;
}

.standard-datetime:focus-within .standard-datetime-icon {
  color: var(--ds-accent-telegram);
}

.standard-datetime-field {
  flex: 1 1 auto;
  min-width: 0;
  width: 100%;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--ds-text-primary);
  color-scheme: light dark;
  font-family: inherit;
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-normal);
  padding: var(--ds-space-2) 0;
}

.standard-datetime-field::-webkit-calendar-picker-indicator {
  cursor: pointer;
  opacity: var(--ds-opacity-muted);
}

.standard-datetime-clear {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-control-sm);
  height: var(--ds-control-sm);
  padding: 0;
  border: 0;
  border-radius: var(--ds-radius-pill);
  background: transparent;
  color: var(--ds-text-secondary);
  cursor: pointer;
  transition:
    background-color var(--ds-duration-fast) var(--ds-ease-standard),
    color var(--ds-duration-fast) var(--ds-ease-standard);
}

.standard-datetime-clear:hover {
  background: var(--ds-surface-hover);
  color: var(--ds-text-primary);
}
</style>
