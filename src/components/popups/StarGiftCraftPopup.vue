<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import styles from './starGiftCraftPopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const submitting = ref(false);
const gifts = computed(() => props.popupProps.gifts || []);
const selected = computed(() => props.popupProps.selected || []);
const closeIcon = getIconContent('close');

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
div(:class="styles.popup" data-testid="star-gift-craft-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
    div(:class="styles.icon" aria-hidden="true") ✨
    h2 {{ t('StarGiftCraft') }}
  section(v-if="props.popupProps.loading" :class="styles.body" role="status") {{ t('Loading') }}
  section(v-else-if="props.popupProps.error" :class="styles.body" role="alert")
    p {{ props.popupProps.error.message || t('Error.AnError') }}
    button.btn-secondary(type="button" @click="props.popupProps.onReload?.()") {{ t('Retry') }}
  section(v-else :class="styles.body")
    p(v-if="!gifts.length" :class="styles.hint") {{ t('StarGiftCraftNoGifts') }}
    label(v-for="(gift, index) in gifts" :key="gift.input?.msg_id || index" :class="styles.item")
      input(type="checkbox" :checked="isSelected(index)" @change="props.popupProps.onToggle(index)")
      span {{ gift.raw?.title || gift.raw?.slug || t('StarGiftTitle') }}
  footer(:class="styles.footer")
    button.btn-secondary(type="button" @click="props.controller.requestClose()") {{ t('Cancel') }}
    button.btn-primary(v-if="!props.popupProps.loading && !props.popupProps.error" type="button" :disabled="submitting || !selected.length" @click="submit") {{ t(submitting ? 'Loading' : 'StarGiftCraftConfirm') }}
</template>
