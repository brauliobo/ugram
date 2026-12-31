<script setup>
import {computed, ref} from 'vue';
import {getIconContent} from '@components/icon';

const props = defineProps({
  modelValue: {type: Boolean, default: undefined},
  checked: {type: Boolean, default: undefined},
  variant: {type: String, default: 'checkbox'},
  label: {type: String, default: ''},
  subtitle: {type: String, default: ''},
  disabled: {type: Boolean, default: false},
  indeterminate: {type: Boolean, default: false},
  inputId: {type: String, default: undefined},
  name: {type: String, default: undefined},
  value: {type: [String, Number, Boolean], default: undefined},
  inputTestId: {type: String, default: undefined},
  ariaLabel: {type: String, default: undefined},
  ariaLabelledby: {type: String, default: undefined},
  inputRole: {type: String, default: undefined},
  stopPropagation: {type: Boolean, default: false},
  alignRight: {type: Boolean, default: false},
  inputClass: {type: [String, Array, Object], default: undefined}
});

const emit = defineEmits(['update:modelValue', 'change']);

const el = ref(null);
const inputEl = ref(null);
const checkIcon = getIconContent('check');

const isChecked = computed(() => {
  if(props.modelValue !== undefined) {
    return Boolean(props.modelValue);
  }
  return Boolean(props.checked);
});

const isToggle = computed(() => props.variant === 'toggle');
const resolvedAriaLabel = computed(() => props.ariaLabel || props.label || undefined);

function onRootClick(event) {
  if(props.stopPropagation) {
    event.stopPropagation();
  }
}

function onChange(event) {
  if(props.stopPropagation) {
    event.stopPropagation();
  }
  if(props.disabled) {
    return;
  }
  const next = Boolean(event?.target?.checked);
  emit('update:modelValue', next);
  emit('change', next, event);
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
label.standard-checkbox(
  ref="el"
  :class="[isToggle ? 'is-toggle' : 'is-checkbox', {'is-checked': isChecked, 'is-indeterminate': indeterminate, 'is-disabled': disabled, 'is-right': alignRight}]"
  @click="onRootClick"
)
  input.standard-checkbox-input(
    ref="inputEl"
    type="checkbox"
    :id="inputId"
    :name="name"
    :value="value"
    :class="inputClass"
    :checked="isChecked"
    :indeterminate="indeterminate"
    :disabled="disabled"
    :data-testid="inputTestId"
    :role="inputRole || (isToggle ? 'switch' : undefined)"
    :aria-label="resolvedAriaLabel"
    :aria-labelledby="ariaLabelledby"
    @change="onChange"
  )
  span.standard-checkbox-toggle(v-if="isToggle" aria-hidden="true")
    span.standard-checkbox-toggle-thumb
  span.standard-checkbox-box(v-else="" aria-hidden="true")
    span.standard-checkbox-check.ds-inline-icon.tgico(v-if="isChecked && !indeterminate") {{ checkIcon }}
    span.standard-checkbox-dash(v-else-if="indeterminate")
  span.standard-checkbox-content(v-if="label || subtitle")
    span.standard-checkbox-label(v-if="label") {{ label }}
    span.standard-checkbox-subtitle(v-if="subtitle") {{ subtitle }}
  slot
</template>

<style scoped>
.standard-checkbox {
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

.standard-checkbox.is-right {
  flex-direction: row-reverse;
  justify-content: space-between;
  width: 100%;
}

.standard-checkbox.is-disabled {
  opacity: var(--ds-opacity-disabled);
  cursor: default;
  pointer-events: none;
}

.standard-checkbox-input {
  position: absolute;
  opacity: 0;
  width: var(--ds-space-px);
  height: var(--ds-space-px);
  margin: 0;
  padding: 0;
  z-index: 0;
  pointer-events: none;
}

.standard-checkbox-box {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-space-5);
  height: var(--ds-space-5);
  border: var(--ds-border-width-medium) solid var(--ds-text-secondary);
  border-radius: var(--ds-radius-xs);
  background: transparent;
  color: var(--ds-on-accent);
  box-sizing: border-box;
  transition:
    background-color var(--ds-duration-fast) var(--ds-ease-standard),
    border-color var(--ds-duration-fast) var(--ds-ease-standard),
    box-shadow var(--ds-duration-fast) var(--ds-ease-standard);
}

.standard-checkbox:hover:not(.is-disabled) .standard-checkbox-box {
  border-color: var(--ds-accent-telegram);
}

.standard-checkbox.is-checked .standard-checkbox-box,
.standard-checkbox.is-indeterminate .standard-checkbox-box {
  border-color: var(--ds-accent-telegram);
  background: var(--ds-accent-telegram);
}

.standard-checkbox-input:focus-visible + .standard-checkbox-box,
.standard-checkbox-input:focus-visible + .standard-checkbox-toggle {
  box-shadow: var(--ds-ring-accent);
}

.standard-checkbox-check {
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-bold);
  color: var(--ds-on-accent);
}

.standard-checkbox-dash {
  width: var(--ds-space-2-5);
  height: var(--ds-border-width-medium);
  border-radius: var(--ds-radius-pill);
  background: var(--ds-on-accent);
}

.standard-checkbox-toggle {
  flex: 0 0 auto;
  position: relative;
  display: inline-flex;
  align-items: center;
  width: var(--ds-space-9);
  height: var(--ds-space-5);
  padding: var(--ds-space-0-5);
  border-radius: var(--ds-radius-pill);
  background: var(--ds-border-strong);
  box-sizing: border-box;
  transition:
    background-color var(--ds-duration-fast) var(--ds-ease-standard),
    box-shadow var(--ds-duration-fast) var(--ds-ease-standard);
}

.standard-checkbox.is-checked .standard-checkbox-toggle {
  background: var(--ds-accent-telegram);
}

.standard-checkbox-toggle-thumb {
  width: var(--ds-space-4);
  height: var(--ds-space-4);
  border-radius: var(--ds-radius-round);
  background: var(--ds-on-accent);
  box-shadow: var(--ds-shadow-sm);
  transform: translateX(0);
  transition: transform var(--ds-duration-fast) var(--ds-ease-standard);
}

.standard-checkbox.is-checked .standard-checkbox-toggle-thumb {
  transform: translateX(var(--ds-space-4));
}

.standard-checkbox-content {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-0-5);
  min-width: 0;
  flex: 1 1 auto;
}

.standard-checkbox-label {
  color: var(--ds-text-primary);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-snug);
}

.standard-checkbox-subtitle {
  color: var(--ds-text-secondary);
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-tight);
}
</style>
