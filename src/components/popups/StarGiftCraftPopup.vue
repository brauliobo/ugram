<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';
import backend from '@backend';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const submitting = ref(false);
const gifts = computed(() => props.popupProps.gifts || []);
const selected = computed(() => props.popupProps.selected || []);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function isSelected(index) {
  return selected.value.includes(index);
}

async function submit() {
  if(submitting.value || !selected.value.length)
    return;
  submitting.value = true;
  try {
    await props.popupProps.onSubmit?.();
  } finally {
    submitting.value = false;
  }
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
PopupLayout.craft-popup(
  :scrollable="false"
  gap="md"
  data-testid="star-gift-craft-popup-content"
)
  template(#header="")
    Stack.craft-header(direction="column" align="center" gap="sm")
      Button.craft-close(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
      .craft-icon(aria-hidden="true") ✨
      h2.craft-title {{ t('StarGiftCraft') }}
  Stack(v-if="props.popupProps.loading" direction="column" gap="sm" role="status") {{ t('Loading') }}
  Stack(v-else-if="props.popupProps.error" direction="column" gap="sm" role="alert")
    p.craft-hint {{ props.popupProps.error.message || t('Error.AnError') }}
    Button(variant="secondary" @click="props.popupProps.onReload?.()") {{ t('Retry') }}
  Stack(v-else="" direction="column" gap="sm")
    p.craft-hint(v-if="!gifts.length") {{ t('StarGiftCraftNoGifts') }}
    Checkbox.craft-item(
      v-for="(gift, index) in gifts"
      :key="backend.model.gift.savedDetails(gift.saved)?.messageId ?? gift.raw?.id ?? gift.raw?.slug ?? index"
      :checked="isSelected(index)"
      :label="gift.raw?.title || gift.raw?.slug || t('StarGiftTitle')"
      @change="props.popupProps.onToggle(index)"
    )
  template(#footer="")
    Stack(direction="row" justify="end" gap="sm" full-width)
      Button(variant="secondary" @click="props.controller.requestClose()") {{ t('Cancel') }}
      Button(
        v-if="!props.popupProps.loading && !props.popupProps.error"
        variant="primary"
        :disabled="submitting || !selected.length"
        :loading="submitting"
        @click="submit"
      ) {{ t(submitting ? 'Loading' : 'StarGiftCraftConfirm') }}
</template>

<style scoped>
.craft-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  padding: var(--ds-space-4);
  border-radius: var(--ds-radius-xl);
  background: var(--background-color);
}

.craft-header {
  position: relative;
}

.craft-close {
  position: absolute;
  top: 0;
  left: 0;
}

.craft-icon {
  display: grid;
  place-items: center;
  width: var(--ds-space-10);
  height: var(--ds-space-10);
  border-radius: var(--ds-radius-round);
  background: var(--surface-color);
  font-size: var(--ds-text-2xl);
}

.craft-title {
  margin: 0;
  text-align: center;
  font-size: var(--ds-text-2xl);
}

.craft-hint {
  margin: 0;
  color: var(--secondary-text-color);
}

.craft-item {
  padding: var(--ds-space-2-5);
  border-radius: var(--ds-radius-md-lg);
  background: var(--surface-color);
}

.craft-item:hover {
  background: var(--ds-hover-surface, var(--light-secondary-text-color));
}
</style>
