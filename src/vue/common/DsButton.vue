<script setup>
import DsIcon from '@/vue/common/DsIcon.vue';

const props = defineProps({
  variant: {type: String, default: 'primary'},
  size: {type: String, default: 'md'},
  type: {type: String, default: 'button'},
  icon: {type: String, default: undefined},
  fullWidth: {type: Boolean, default: false},
  disabled: {type: Boolean, default: false},
  loading: {type: Boolean, default: false},
  testId: {type: String, default: undefined},
  ariaLabel: {type: String, default: undefined}
});

const emit = defineEmits(['click']);

function onClick(event) {
  if(props.disabled || props.loading) return;
  emit('click', event);
}
</script>

<template lang="pug">
button.ds-button(
  :type="type"
  :disabled="disabled || loading"
  :aria-busy="loading ? 'true' : undefined"
  :aria-label="ariaLabel"
  :data-testid="testId"
  :class="[`ds-button--${variant}`, `ds-button--${size}`, {'is-full-width': fullWidth, 'is-loading': loading}]"
  @click="onClick"
)
  DsIcon(v-if="icon" :name="icon" size="md")
  span.ds-button__label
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
