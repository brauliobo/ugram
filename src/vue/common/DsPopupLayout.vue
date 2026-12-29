<script setup>
import {useSlots} from 'vue';

defineProps({
  title: {type: String, default: ''},
  subtitle: {type: String, default: ''},
  scrollable: {type: Boolean, default: true},
  centered: {type: Boolean, default: false},
  compact: {type: Boolean, default: false},
  gap: {type: String, default: 'md'}
});

const slots = useSlots();
</script>

<template lang="pug">
.ds-popup-layout(
  :class="[`ds-popup-layout--gap-${gap}`, {'is-centered': centered, 'is-compact': compact}]"
)
  .ds-popup-layout__header(v-if="title || subtitle || slots.header")
    slot(name="header")
      .ds-popup-layout__title(v-if="title") {{ title }}
      .ds-popup-layout__subtitle(v-if="subtitle") {{ subtitle }}
  .ds-popup-layout__body(:class="{'is-scrollable': scrollable}")
    slot
  .ds-popup-layout__footer(v-if="slots.footer")
    slot(name="footer")
</template>

<style scoped>
.ds-popup-layout {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  min-height: 0;
  color: var(--primary-text-color);
  box-sizing: border-box;
}

.ds-popup-layout--gap-xs {
  gap: var(--ds-space-1-5);
}

.ds-popup-layout--gap-sm {
  gap: var(--ds-space-2);
}

.ds-popup-layout--gap-md {
  gap: var(--ds-space-3);
}

.ds-popup-layout--gap-lg {
  gap: var(--ds-space-4);
}

.ds-popup-layout.is-centered {
  align-items: center;
  text-align: center;
}

.ds-popup-layout__header {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-1);
  flex: 0 0 auto;
  min-width: 0;
}

.ds-popup-layout__title {
  color: var(--primary-text-color);
  font-size: var(--ds-text-2xl);
  font-weight: var(--ds-weight-semibold);
  line-height: var(--ds-leading-snug);
}

.ds-popup-layout__subtitle {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-normal);
}

.ds-popup-layout__body {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  gap: inherit;
}

.ds-popup-layout__body.is-scrollable {
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-width: thin;
}

.ds-popup-layout__footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex: 0 0 auto;
  gap: var(--ds-space-2);
  padding-top: var(--ds-space-2);
}
</style>
