<script setup>
import {useSlots} from 'vue';

defineProps({
  title: {type: String, default: ''},
  caption: {type: String, default: ''},
  variant: {type: String, default: 'card'},
  padded: {type: Boolean, default: true},
  gap: {type: String, default: 'sm'}
});

const slots = useSlots();
</script>

<template lang="pug">
section.ds-section(
  :class="[`ds-section--${variant}`, `ds-section--gap-${gap}`, {'is-padded': padded}]"
)
  .ds-section__header(v-if="title || slots.header")
    slot(name="header")
      h3.ds-section__title {{ title }}
  .ds-section__body
    slot
  p.ds-section__caption(v-if="caption || slots.caption")
    slot(name="caption") {{ caption }}
</template>

<style scoped>
.ds-section {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}

.ds-section--card {
  border-radius: var(--ds-radius-lg-xl);
  background: var(--surface-color);
  overflow: hidden;
}

.ds-section--subtle {
  border-radius: var(--ds-radius-lg);
  background: var(--ds-surface-subtle);
}

.ds-section--plain {
  background: transparent;
}

.ds-section.is-padded {
  padding: var(--ds-space-3) var(--ds-space-4);
}

.ds-section--gap-xs .ds-section__body {
  gap: var(--ds-space-1);
}

.ds-section--gap-sm .ds-section__body {
  gap: var(--ds-space-2);
}

.ds-section--gap-md .ds-section__body {
  gap: var(--ds-space-3);
}

.ds-section--gap-lg .ds-section__body {
  gap: var(--ds-space-4);
}

.ds-section__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-2);
  margin-bottom: var(--ds-space-2);
}

.ds-section__title {
  margin: 0;
  color: var(--primary-color);
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-semibold);
  line-height: var(--ds-leading-snug);
}

.ds-section__body {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.ds-section__caption {
  margin: var(--ds-space-2) 0 0;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-normal);
}
</style>
