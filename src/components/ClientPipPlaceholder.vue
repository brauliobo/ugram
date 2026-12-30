<script setup>
import {computed} from 'vue';
import I18n from '@lib/langPack';
import Button from '@/vue/common/buttons/Button.vue';
import Stack from '@/vue/common/layout/Stack.vue';

const props = defineProps({
  onReturn: {type: Function, default: undefined}
});

const titleText = computed(() => I18n.format('ClientPip.PlaceholderTitle', true));
const descriptionText = computed(() => I18n.format('ClientPip.PlaceholderDescription', true));
const buttonText = computed(() => I18n.format('ClientPip.ReturnToTab', true));

function handleReturn() {
  props.onReturn?.();
}
</script>

<template lang="pug">
.client-pip-screen
  Stack.client-pip-content(direction="column" align="center" gap="md")
    .client-pip-title {{ titleText }}
    .client-pip-description {{ descriptionText }}
    Button.client-pip-button(variant="primary" size="md" @click="handleReturn") {{ buttonText }}
</template>

<style scoped>
.client-pip-screen {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--ds-space-8);
  background-color: var(--body-background-color);
  color: var(--primary-text-color);
}

.client-pip-content {
  max-width: var(--ds-size-360);
  text-align: center;
}

.client-pip-title {
  font-size: var(--ds-text-2xl);
  font-weight: var(--font-weight-bold);
}

.client-pip-description {
  color: var(--secondary-text-color);
}

.client-pip-button {
  margin-top: var(--ds-space-4);
  padding-inline: var(--ds-space-8);
  text-transform: none;
}
</style>
