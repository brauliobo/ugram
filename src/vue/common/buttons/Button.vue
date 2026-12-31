<script setup>
import {ref} from 'vue';
import Icon from '@/vue/common/display/Icon.vue';

const props = defineProps({
  variant: {type: String, default: 'primary'},
  size: {type: String, default: 'md'},
  type: {type: String, default: 'button'},
  icon: {type: String, default: undefined},
  iconSize: {type: String, default: undefined},
  iconOnly: {type: Boolean, default: false},
  fullWidth: {type: Boolean, default: false},
  disabled: {type: Boolean, default: false},
  loading: {type: Boolean, default: false},
  testId: {type: String, default: undefined},
  ariaLabel: {type: String, default: undefined}
});

const emit = defineEmits(['click']);
const el = ref(null);

function onClick(event) {
  if(props.disabled || props.loading) return;
  emit('click', event);
}

defineExpose({
  el,
  get $el() {
    return el.value;
  },
  focus: () => el.value?.focus?.(),
  scrollIntoView: (...args) => el.value?.scrollIntoView?.(...args)
});
</script>

<template lang="pug">
button.ds-button(
  ref="el"
  :type="type"
  :disabled="disabled || loading"
  :aria-busy="loading ? 'true' : undefined"
  :aria-label="ariaLabel"
  :data-testid="testId"
  :class="[`ds-button--${variant}`, `ds-button--${size}`, {'is-full-width': fullWidth, 'is-loading': loading, 'is-icon-only': iconOnly}]"
  @click="onClick"
)
  Icon(v-if="icon" :name="icon" :size="iconSize || (size === 'xs' ? 'sm' : 'md')")
  span.ds-button__label(v-if="!iconOnly")
    slot
</template>

<style scoped>
.ds-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--ds-space-2);
  border: 0;
  border-radius: var(--ds-radius-md-lg);
  font-family: inherit;
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-snug);
  cursor: pointer;
  white-space: nowrap;
  box-sizing: border-box;
  transition:
    background-color var(--ds-duration-fast) var(--ds-ease-standard),
    opacity var(--ds-duration-fast) var(--ds-ease-standard);
}

.ds-button--xs {
  min-height: var(--ds-space-6-5);
  padding: var(--ds-space-1) var(--ds-space-2);
  font-size: var(--ds-text-xs);
}

.ds-button--sm {
  min-height: var(--ds-space-8);
  padding: var(--ds-space-1-5) var(--ds-space-3);
  font-size: var(--ds-text-sm);
}

.ds-button--md {
  min-height: var(--ds-space-10);
  padding: var(--ds-space-2) var(--ds-space-4);
  font-size: var(--ds-text-md);
}

.ds-button--lg {
  min-height: var(--ds-space-12);
  padding: var(--ds-space-2-5) var(--ds-space-5);
  font-size: var(--ds-text-xl);
}

.ds-button.is-full-width {
  width: 100%;
}

.ds-button.is-icon-only {
  padding: 0;
  border-radius: var(--ds-radius-round);
}

.ds-button.is-icon-only.ds-button--xs {
  width: var(--ds-space-6-5);
  height: var(--ds-space-6-5);
}

.ds-button.is-icon-only.ds-button--sm {
  width: var(--ds-space-8);
  height: var(--ds-space-8);
}

.ds-button.is-icon-only.ds-button--md {
  width: var(--ds-space-10);
  height: var(--ds-space-10);
}

.ds-button--subtle {
  background: transparent;
  color: var(--secondary-text-color);
}

.ds-button--subtle:hover:not(:disabled) {
  background: var(--ds-hover-surface);
  color: var(--primary-text-color);
}

.ds-button--primary {
  background: var(--primary-color);
  color: var(--ds-color-white);
}

.ds-button--primary:hover:not(:disabled) {
  background: var(--dark-primary-color, var(--primary-color));
}

.ds-button--secondary {
  background: var(--ds-surface-subtle);
  color: var(--primary-text-color);
}

.ds-button--secondary:hover:not(:disabled) {
  background: var(--ds-hover-surface, var(--light-secondary-text-color));
}

.ds-button--ghost {
  background: transparent;
  color: var(--primary-color);
}

.ds-button--ghost:hover:not(:disabled) {
  background: color-mix(in srgb, var(--primary-color) var(--ds-pct-10), transparent);
}

.ds-button--danger {
  background: transparent;
  color: var(--danger-color);
}

.ds-button--danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--danger-color) var(--ds-pct-10), transparent);
}

.ds-button--danger-solid {
  background: var(--danger-color);
  color: var(--ds-color-white);
}

.ds-button:disabled {
  opacity: var(--ds-opacity-disabled);
  cursor: default;
}

.ds-button__label {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-1-5);
}
</style>
