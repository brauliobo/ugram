<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import StarGiftSticker from '@components/stargifts/StarGiftSticker.vue';
import styles from './starGiftUpgradePopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const keepInfo = ref(true);
const preview = computed(() => props.popupProps.preview || {});
const prices = computed(() => preview.value.next_prices || []);
const price = computed(() => prices.value.at(-1)?.upgrade_stars || 0);
const titleKey = computed(() => props.popupProps.descriptionForPeerId ? 'StarGiftUpgradeTitleFor' : 'StarGiftUpgradeTitle');
const subtitleKey = computed(() => props.popupProps.descriptionForPeerId ? 'StarGiftUpgradeSubtitleFor' : 'StarGiftUpgradeSubtitle');
const confirmKey = computed(() => props.popupProps.freeUpgrade ? 'StarGiftUpgradeFree' : props.popupProps.descriptionForPeerId ? 'StarGiftUpgradePrepaid' : 'StarGiftUpgrade');
const closeIcon = getIconContent('close');

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function submit() {
  props.popupProps.onKeepInfo(keepInfo.value);
  void props.popupProps.onSubmit();
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="star-gift-upgrade-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
    StarGiftSticker(:class="styles.sticker" :gift="props.popupProps.gift" :size="104" :show-backdrop="true")
    h2 {{ t(titleKey) }}
    p {{ t(subtitleKey, [props.popupProps.peerName || '']) }}
  section(:class="styles.body")
    article(v-for="feature in ['Unique', 'Transferable', 'Tradable']" :key="feature" :class="styles.feature")
      span(:class="styles.featureIcon") ✦
      div
        strong {{ t(`StarGiftUpgrade${feature}Title`) }}
        p {{ t(`StarGiftUpgrade${feature}Text`) }}
    label(v-if="!props.popupProps.descriptionForPeerId" :class="styles.checkbox")
      input(v-model="keepInfo" type="checkbox")
      span {{ t('StarGiftUpgradeKeepInfo') }}
    button(v-if="prices.length > 1 && !props.popupProps.canPrepay" type="button" :class="styles.priceLink" @click="props.popupProps.onPriceDetails()") {{ t('StarGiftPriceDecreaseLink') }}
  footer(:class="styles.footer")
    button.btn-secondary(type="button" @click="props.controller.requestClose()") {{ t(props.popupProps.descriptionForPeerId && !props.popupProps.canPrepay ? 'OK' : 'Cancel') }}
    button.btn-primary(v-if="!props.popupProps.descriptionForPeerId || props.popupProps.canPrepay" type="button" :disabled="props.popupProps.loading" data-testid="star-gift-upgrade-confirm" @click="submit") {{ t(confirmKey, [price]) }}
</template>
