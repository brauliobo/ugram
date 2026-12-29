<script setup>
import {useSlots} from 'vue';

defineProps({
  title: {type: String, default: ''},
  variant: {type: String, default: 'accent'},
  uppercase: {type: Boolean, default: false},
  divider: {type: Boolean, default: false},
  testId: {type: String, default: undefined}
});

const slots = useSlots();
</script>

<template lang="pug">
.ds-section-header(
  :class="[`ds-section-header--${variant}`, {'is-uppercase': uppercase, 'has-divider': divider}]"
  :data-testid="testId"
)
  span.ds-section-header__title
    slot {{ title }}
  span.ds-section-header__trailing(v-if="slots.trailing")
    slot(name="trailing")
</template>

<style scoped>
.ds-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-2);
  width: 100%;
  padding: var(--ds-space-3) var(--ds-space-4) var(--ds-space-1-5);
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-semibold);
  line-height: var(--ds-leading-snug);
  box-sizing: border-box;
}

.ds-section-header--accent {
  color: var(--primary-color);
}

.ds-section-header--muted {
  color: var(--secondary-text-color);
}

.ds-section-header.is-uppercase {
  font-size: var(--ds-text-sm);
  letter-spacing: var(--ds-tracking-wide);
  text-transform: uppercase;
}

.ds-section-header.has-divider {
  border-block-start: var(--ds-border-divider);
  margin-block-start: var(--ds-space-2);
  padding-block-start: var(--ds-space-3-5);
}

.ds-section-header__title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ds-section-header__trailing {
  flex: 0 0 auto;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-regular);
}
</style>
