<script setup>
import {computed, nextTick, onMounted, ref, watch} from 'vue';

const props = defineProps({
  modelValue: {type: String, default: ''},
  label: {type: String, default: ''},
  placeholder: {type: String, default: ''},
  ariaLabel: {type: String, default: ''},
  inputId: {type: String, default: undefined},
  name: {type: String, default: undefined},
  inputTestId: {type: String, default: undefined},
  maxlength: {type: [Number, String], default: undefined},
  rows: {type: [Number, String], default: 2},
  maxHeight: {type: Number, default: 180},
  disabled: {type: Boolean, default: false},
  readonly: {type: Boolean, default: false},
  required: {type: Boolean, default: false},
  autofocus: {type: Boolean, default: false},
  autocomplete: {type: String, default: 'off'},
  ariaInvalid: {type: [Boolean, String], default: undefined},
  showCounter: {type: Boolean, default: false},
  variant: {type: String, default: 'outlined'},
  inputClass: {type: [String, Array, Object], default: undefined}
});

const emit = defineEmits(['update:modelValue', 'input', 'focus', 'blur', 'keydown']);

const el = ref(null);
const textareaEl = ref(null);
const isFocused = ref(false);

const stringValue = computed(() => String(props.modelValue ?? ''));
const hasValue = computed(() => stringValue.value.length > 0);
const maxLengthNum = computed(() => {
  const parsed = Number(props.maxlength);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
});
const remainingChars = computed(() => {
  if(!maxLengthNum.value) return undefined;
  return maxLengthNum.value - stringValue.value.length;
});
const resolvedAriaLabel = computed(() => props.ariaLabel || props.label || props.placeholder || undefined);
const resolvedPlaceholder = computed(() => {
  if(props.variant === 'outlined' && props.label) return ' ';
  return props.placeholder || '';
});

function resize() {
  const field = textareaEl.value;
  if(!field) return;
  field.style.height = 'auto';
  const scrollHeight = field.scrollHeight;
  if(scrollHeight > 0) {
    const capped = Math.min(scrollHeight, props.maxHeight);
    field.style.height = `${capped}px`;
    field.style.overflowY = scrollHeight > props.maxHeight ? 'auto' : 'hidden';
  }
}

function onInput(event) {
  const value = event?.target?.value ?? '';
  emit('update:modelValue', value);
  emit('input', value, event);
  void nextTick(resize);
}

function onFocus(event) {
  isFocused.value = true;
  emit('focus', event);
}

function onBlur(event) {
  isFocused.value = false;
  emit('blur', event);
}

function focus() {
  textareaEl.value?.focus?.();
}

function blur() {
  textareaEl.value?.blur?.();
}

function select() {
  textareaEl.value?.select?.();
}

watch(() => props.modelValue, () => {
  void nextTick(resize);
});

onMounted(() => {
  resize();
  if(props.autofocus) {
    focus();
  }
});

defineExpose({
  el,
  get $el() {
    return el.value;
  },
  focus,
  blur,
  select,
  resize,
  textareaEl
});
</script>

<template lang="pug">
.standard-textarea(
  ref="el"
  :class="[`is-${variant}`, {'is-focused': isFocused, 'has-value': hasValue, 'is-disabled': disabled, 'is-invalid': ariaInvalid === true || ariaInvalid === 'true'}]"
)
  label.standard-textarea-label(
    v-if="label"
    :for="inputId"
  ) {{ label }}
  textarea.standard-textarea-field(
    ref="textareaEl"
    :id="inputId"
    :name="name"
    :class="inputClass"
    :value="stringValue"
    :rows="rows"
    :maxlength="maxlength"
    :placeholder="resolvedPlaceholder"
    :aria-label="resolvedAriaLabel"
    :aria-invalid="ariaInvalid"
    :data-testid="inputTestId"
    :disabled="disabled"
    :readonly="readonly"
    :required="required"
    :autocomplete="autocomplete"
    @input="onInput"
    @focus="onFocus"
    @blur="onBlur"
    @keydown="emit('keydown', $event)"
  )
  span.standard-textarea-counter(
    v-if="showCounter && maxLengthNum && (isFocused || remainingChars <= 20)"
    :class="{'is-warning': remainingChars <= 10}"
  ) {{ remainingChars }}
</template>

<style scoped>
.standard-textarea {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}

.standard-textarea.is-outlined {
  padding: var(--ds-space-2-5) var(--ds-space-3-5);
  border: var(--ds-border-width-hairline) solid var(--input-search-border-color, var(--border-color));
  border-radius: var(--ds-radius-lg);
  background: transparent;
  transition: border-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.standard-textarea.is-outlined:hover:not(.is-disabled) {
  border-color: var(--secondary-text-color);
}

.standard-textarea.is-outlined.is-focused {
  border-color: var(--primary-color);
  box-shadow: inset 0 0 0 var(--ds-border-width-hairline) var(--primary-color);
}

.standard-textarea.is-underline {
  padding: var(--ds-space-1-5) 0 var(--ds-space-2);
  border-bottom: var(--ds-border-width-hairline) solid var(--border-color);
  transition: border-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.standard-textarea.is-underline.is-focused {
  border-bottom-color: var(--primary-color);
}

.standard-textarea.is-plain {
  padding: var(--ds-space-2) var(--ds-space-3);
  border: var(--ds-border-subtle-line);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-subtle);
}

.standard-textarea.is-plain.is-focused {
  border-color: var(--primary-color);
}

.standard-textarea.is-invalid {
  border-color: var(--danger-color);
}

.standard-textarea.is-disabled {
  opacity: var(--ds-opacity-disabled);
}

.standard-textarea-label {
  display: block;
  margin-bottom: var(--ds-space-1);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-tight);
  pointer-events: none;
  transition: color var(--ds-duration-fast) var(--ds-ease-standard);
}

.standard-textarea.is-focused .standard-textarea-label {
  color: var(--primary-color);
}

.standard-textarea.is-invalid .standard-textarea-label {
  color: var(--danger-color);
}

.standard-textarea-field {
  width: 100%;
  min-width: 0;
  min-height: var(--ds-space-6);
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--primary-text-color);
  font-family: inherit;
  font-size: var(--ds-text-xl);
  line-height: var(--ds-leading-normal);
  resize: none;
  overflow-x: hidden;
  overflow-y: hidden;
  scrollbar-width: thin;
  box-sizing: border-box;
}

.standard-textarea-field::placeholder {
  color: var(--secondary-text-color);
}

.standard-textarea-field::-webkit-scrollbar {
  width: var(--ds-space-1);
}

.standard-textarea-field::-webkit-scrollbar-thumb {
  border-radius: var(--ds-radius-pill);
  background: var(--scrollbar-color);
}

.standard-textarea-counter {
  align-self: flex-end;
  margin-top: var(--ds-space-1);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-none);
}

.standard-textarea-counter.is-warning {
  color: var(--danger-color);
}
</style>
