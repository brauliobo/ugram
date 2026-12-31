<script setup>
import {computed, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';

const props = defineProps({
  modelValue: {type: String, default: ''},
  placeholder: {type: String, default: ''},
  ariaLabel: {type: String, default: ''},
  inputTestId: {type: String, default: undefined},
  clearTestId: {type: String, default: undefined},
  clearLabel: {type: String, default: 'Clear'},
  clearable: {type: Boolean, default: true},
  autofocus: {type: Boolean, default: false},
  disabled: {type: Boolean, default: false},
  autocomplete: {type: String, default: 'off'},
  enterkeyhint: {type: String, default: undefined},
  ariaControls: {type: String, default: undefined},
  ariaActivedescendant: {type: String, default: undefined},
  ariaAutocomplete: {type: String, default: undefined},
  inputId: {type: String, default: undefined},
  inputName: {type: String, default: undefined},
  inputClass: {type: [String, Array, Object], default: undefined}
});

const emit = defineEmits(['update:modelValue', 'input', 'clear', 'keydown', 'focus', 'blur']);

const el = ref(null);
const inputEl = ref(null);
const searchIcon = getIconContent('search');
const closeIcon = getIconContent('close');

const hasValue = computed(() => String(props.modelValue || '').length > 0);
const resolvedAriaLabel = computed(() => props.ariaLabel || props.placeholder || undefined);

function onInput(event) {
  const value = event?.target?.value ?? '';
  emit('update:modelValue', value);
  emit('input', value, event);
}

function onClear() {
  if(props.disabled) {
    return;
  }
  emit('update:modelValue', '');
  emit('input', '');
  emit('clear');
  inputEl.value?.focus?.();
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
  inputEl
});
</script>

<template lang="pug">
.standard-search-input(ref="el" :class="{'is-disabled': props.disabled, 'has-value': hasValue}")
  span.standard-search-input-icon.ds-inline-icon.tgico(aria-hidden="true") {{ searchIcon }}
  input.standard-search-input-field(
    ref="inputEl"
    type="search"
    :id="props.inputId"
    :name="props.inputName"
    :class="props.inputClass"
    :value="props.modelValue"
    :placeholder="props.placeholder"
    :aria-label="resolvedAriaLabel"
    :data-testid="props.inputTestId"
    :disabled="props.disabled"
    :autocomplete="props.autocomplete"
    :enterkeyhint="props.enterkeyhint"
    :aria-controls="props.ariaControls"
    :aria-activedescendant="props.ariaActivedescendant"
    :aria-autocomplete="props.ariaAutocomplete"
    @input="onInput"
    @keydown="emit('keydown', $event)"
    @focus="emit('focus', $event)"
    @blur="emit('blur', $event)"
  )
  button.standard-search-input-clear(
    v-if="props.clearable && hasValue && !props.disabled"
    type="button"
    :aria-label="props.clearLabel"
    :data-testid="props.clearTestId"
    @click="onClear"
  )
    span.ds-inline-icon.tgico(aria-hidden="true") {{ closeIcon }}
</template>

<style scoped>
.standard-search-input {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
  width: 100%;
  min-height: var(--ds-bar-height);
  padding: 0 var(--ds-space-3);
  border: var(--ds-border-subtle-line);
  border-radius: var(--ds-radius-pill);
  background: var(--ds-surface-subtle);
  color: var(--ds-text-primary);
  box-sizing: border-box;
  transition:
    border-color var(--ds-duration-fast) var(--ds-ease-standard),
    background-color var(--ds-duration-fast) var(--ds-ease-standard),
    box-shadow var(--ds-duration-fast) var(--ds-ease-standard);
}

.standard-search-input:focus-within {
  border-color: var(--ds-border-accent-strong);
  background: var(--ds-surface-elevated);
  box-shadow: var(--ds-ring-accent);
}

.standard-search-input.is-disabled {
  opacity: var(--ds-opacity-disabled);
  pointer-events: none;
}

.standard-search-input-icon {
  font-size: var(--ds-text-xl);
  color: var(--ds-text-secondary);
  pointer-events: none;
}

.standard-search-input:focus-within .standard-search-input-icon {
  color: var(--ds-accent-telegram);
}

.standard-search-input-field {
  flex: 1 1 auto;
  min-width: 0;
  width: 100%;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--ds-text-primary);
  font-family: inherit;
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-normal);
  padding: var(--ds-space-2) 0;
  appearance: none;
  -webkit-appearance: none;
}

.standard-search-input-field::placeholder {
  color: var(--ds-text-secondary);
}

.standard-search-input-field::-webkit-search-decoration,
.standard-search-input-field::-webkit-search-cancel-button,
.standard-search-input-field::-webkit-search-results-button,
.standard-search-input-field::-webkit-search-results-decoration {
  -webkit-appearance: none;
  appearance: none;
  display: none;
}

.standard-search-input-clear {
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

.standard-search-input-clear:hover {
  background: var(--ds-surface-hover);
  color: var(--ds-text-primary);
}
</style>
