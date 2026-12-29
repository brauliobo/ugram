<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import StarGiftSticker from '@components/stargifts/StarGiftSticker.vue';
import {getCollectibleName} from '@appManagers/utils/gifts/getCollectibleName';
import styles from './starGiftWearPopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const gift = computed(() => props.popupProps.gift?.raw || {});
const title = computed(() => getCollectibleName(gift.value));
const peerName = computed(() => props.popupProps.peerName || '');
const closeIcon = getIconContent('close');

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="star-gift-wear-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
    StarGiftSticker(:class="styles.gift" :gift="props.popupProps.gift" :size="108" :show-backdrop="true")
    h2(:class="styles.peer") {{ peerName }}
    p(:class="styles.status") {{ t('Online') }}
  section(:class="styles.body")
    h3(:class="styles.title") {{ t('StarGiftWearTitle', [title]) }}
    p(:class="styles.subtitle") {{ t('StarGiftWearSubtitle') }}
    ul(:class="styles.benefits")
      li
        span(:class="styles.benefitIcon") ✦
        div
          strong {{ t('StarGiftWearBenefit1Title') }}
          p {{ t('StarGiftWearBenefit1Text') }}
      li
        span(:class="styles.benefitIcon") ◈
        div
          strong {{ t('StarGiftWearBenefit2Title') }}
          p {{ t('StarGiftWearBenefit2Text') }}
      li
        span(:class="styles.benefitIcon") ✓
        div
          strong {{ t('StarGiftWearBenefit3Title') }}
          p {{ t('StarGiftWearBenefit3Text') }}
  footer(:class="styles.footer")
    button.btn-primary(type="button" data-testid="star-gift-wear-confirm" @click="props.popupProps.onSubmit()") {{ t('StarGiftWearStart') }}
</template>
