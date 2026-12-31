<script setup>
import {computed, onMounted, ref} from 'vue';

const props = defineProps({
  modelValue: {type: [String, Number], default: ''},
  label: {type: String, default: ''},
  placeholder: {type: String, default: ''},
  ariaLabel: {type: String, default: ''},
  type: {type: String, default: 'text'},
  inputId: {type: String, default: undefined},
  name: {type: String, default: undefined},
  inputTestId: {type: String, default: undefined},
  inputmode: {type: String, default: undefined},
  autocomplete: {type: String, default: 'off'},
  autocapitalize: {type: String, default: undefined},
  spellcheck: {type: [Boolean, String], default: undefined},
  maxlength: {type: [Number, String], default: undefined},
  min: {type: [Number, String], default: undefined},
  max: {type: [Number, String], default: undefined},
  step: {type: [Number, String], default: undefined},
  disabled: {type: Boolean, default: false},
  readonly: {type: Boolean, default: false},
  required: {type: Boolean, default: false},
  autofocus: {type: Boolean, default: false},
  error: {type: String, default: ''},
  hint: {type: String, default: ''},
  variant: {type: String, default: 'outlined'}
});

const emit = defineEmits(['update:modelValue', 'input', 'change', 'focus', 'blur', 'keydown']);

const el = ref(null);
const inputEl = ref(null);
const isFocused = ref(false);

const resolvedAriaLabel = computed(() => props.ariaLabel || props.label || props.placeholder || undefined);

function onInput(event) {
  const value = event?.target?.value ?? '';
  emit('update:modelValue', value);
  emit('input', value, event);
}

function onChange(event) {
  emit('change', event?.target?.value ?? '', event);
}

function focus() {
  inputEl.value?.focus?.();
}

function blur() {
  inputEl.value?.blur?.();
}

function select() {
  inputEl.value?.select?.();
}

onMounted(() => {
  if(props.autofocus) focus();
});

defineExpose({
  el,
  get $el() {
    return el.value;
  },
  focus,
  blur,
  select,
  inputEl
});
</script>

<template lang="pug">
.ds-text-field(
  ref="el"
  :class="[`ds-text-field--${variant}`, {'is-focused': isFocused, 'is-disabled': disabled, 'is-invalid': Boolean(error)}]"
)
  label.ds-text-field__label(v-if="label" :for="inputId") {{ label }}
  .ds-text-field__control
    slot(name="leading")
    input.ds-text-field__input(
      ref="inputEl"
      :id="inputId"
      :name="name"
      :type="type"
      :value="modelValue"
      :placeholder="placeholder"
      :aria-label="resolvedAriaLabel"
      :aria-invalid="error ? 'true' : undefined"
      :data-testid="inputTestId"
      :inputmode="inputmode"
      :autocomplete="autocomplete"
      :autocapitalize="autocapitalize"
      :spellcheck="spellcheck"
      :maxlength="maxlength"
      :min="min"
      :max="max"
      :step="step"
      :disabled="disabled"
      :readonly="readonly"
      :required="required"
      @input="onInput"
      @change="onChange"
      @focus="isFocused = true; emit('focus', $event)"
      @blur="isFocused = false; emit('blur', $event)"
      @keydown="emit('keydown', $event)"
    )
    slot(name="trailing")
  p.ds-text-field__message.is-error(v-if="error") {{ error }}
  p.ds-text-field__message(v-else-if="hint") {{ hint }}
</template>

<style scoped>
.ds-text-field {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-1-5);
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}

.ds-text-field__label {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-tight);
}

.ds-text-field.is-focused .ds-text-field__label {
  color: var(--primary-color);
}

.ds-text-field.is-invalid .ds-text-field__label {
  color: var(--danger-color);
}

.ds-text-field__control {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  transition: border-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.ds-text-field--outlined .ds-text-field__control {
  min-height: var(--ds-space-11);
  padding: var(--ds-space-2) var(--ds-space-3);
  border: var(--ds-border-width-hairline) solid var(--border-color);
  border-radius: var(--ds-radius-md-lg);
  background: var(--ds-surface-subtle);
}

.ds-text-field--outlined.is-focused .ds-text-field__control {
  border-color: var(--primary-color);
}

.ds-text-field--underline .ds-text-field__control {
  min-height: var(--ds-space-10);
  padding: var(--ds-space-1-5) 0;
  border-bottom: var(--ds-border-width-hairline) solid var(--border-color);
}

.ds-text-field--underline.is-focused .ds-text-field__control {
  border-bottom-color: var(--primary-color);
}

.ds-text-field.is-invalid .ds-text-field__control {
  border-color: var(--danger-color);
}

.ds-text-field.is-disabled {
  opacity: var(--ds-opacity-disabled);
}

.ds-text-field__input {
  flex: 1 1 auto;
  min-width: 0;
  width: 100%;
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--primary-text-color);
  font-family: inherit;
  font-size: var(--ds-text-xl);
  line-height: var(--ds-leading-normal);
}

.ds-text-field__input::placeholder {
  color: var(--secondary-text-color);
}

.ds-text-field__message {
  margin: 0;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
}

.ds-text-field__message.is-error {
  color: var(--danger-color);
}
</style>
