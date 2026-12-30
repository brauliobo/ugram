<script setup>
import Icon from '@/vue/common/display/Icon.vue';

defineProps({
  checked: {type: Boolean, default: false},
  disabled: {type: Boolean, default: false},
  size: {type: String, default: 'md'}
});
</script>

<template lang="pug">
span.ds-check-circle(
  aria-hidden="true"
  :class="[`ds-check-circle--${size}`, {'is-checked': checked, 'is-disabled': disabled}]"
)
  Icon(v-if="checked" name="check" size="sm")
</template>

<style scoped>
.ds-check-circle {
  align-items: center;
  border: var(--ds-border-secondary);
  border-radius: var(--ds-radius-round);
  box-sizing: border-box;
  display: inline-flex;
  flex: 0 0 auto;
  justify-content: center;
  transition:
    background-color var(--ds-duration-fast) var(--ds-ease-standard),
    border-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.ds-check-circle--sm {
  height: var(--ds-space-4-5);
  width: var(--ds-space-4-5);
}

.ds-check-circle--md {
  height: var(--ds-space-5-5);
  width: var(--ds-space-5-5);
}

.ds-check-circle--lg {
  height: var(--ds-space-6);
  width: var(--ds-space-6);
}

.ds-check-circle.is-checked {
  background: var(--primary-color);
  border-color: var(--primary-color);
  color: var(--ds-color-white);
}

.ds-check-circle.is-disabled {
  opacity: var(--ds-opacity-disabled);
}
</style>
