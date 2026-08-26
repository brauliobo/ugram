<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import styles from './starGiftAuctionPopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const amount = ref('');
const hideName = ref(false);
const bidding = ref(false);
const result = computed(() => props.popupProps.result || {});
const gift = computed(() => result.value.gift?.raw || result.value.gift || {});
const state = computed(() => result.value.state || {});
const userState = computed(() => result.value.user_state || {});
const closeIcon = getIconContent('close');

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function formatDate(timestamp) {
  return timestamp ? new Date(timestamp * 1000).toLocaleString() : '';
}

async function submit() {
  if(bidding.value)
    return;
  bidding.value = true;
  try {
    await props.popupProps.onBid?.(amount.value, hideName.value);
  } finally {
    bidding.value = false;
  }
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="star-gift-auction-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
    div(:class="styles.icon" aria-hidden="true") 🎁
    h2 {{ t('StarGiftAuction') }}
  section(v-if="props.popupProps.loading" :class="styles.body" role="status") {{ t('Loading') }}
  section(v-else-if="props.popupProps.error" :class="styles.body" role="alert")
    p {{ props.popupProps.error.message || t('Error.AnError') }}
    button.btn-secondary(type="button" @click="props.popupProps.onReload?.()") {{ t('Retry') }}
  section(v-else :class="styles.body")
    h3 {{ gift.title || gift.slug || t('StarGiftAuction') }}
    dl(:class="styles.details")
      div(v-if="state.start_date")
        dt {{ t('Start') }}
        dd {{ formatDate(state.start_date) }}
      div(v-if="state.end_date")
        dt {{ t('End') }}
        dd {{ formatDate(state.end_date) }}
      div(v-if="state.gifts_left !== undefined")
        dt {{ t('StarGiftAuctionGiftsLeft') }}
        dd {{ state.gifts_left }}
      div(v-if="userState.bid_amount !== undefined")
        dt {{ t('StarGiftAuctionCurrentBid') }}
        dd ⭐ {{ userState.bid_amount }}
    p(:class="styles.hint" v-if="state.next_round_at") {{ t('StarGiftAuctionNextRound') }}: {{ formatDate(state.next_round_at) }}
    label(:class="styles.field")
      span {{ t('StarGiftAuctionBid') }}
      input(v-model="amount" type="number" min="1" step="1" inputmode="numeric" :aria-label="t('StarGiftAuctionBid')")
    label(:class="styles.checkbox")
      input(v-model="hideName" type="checkbox")
      span {{ t('StarGiftAuctionHideName') }}
  footer(:class="styles.footer")
    button.btn-secondary(type="button" @click="props.controller.requestClose()") {{ t('Cancel') }}
    button.btn-primary(v-if="!props.popupProps.loading && !props.popupProps.error" type="button" :disabled="bidding || !amount" @click="submit") {{ t(bidding ? 'Loading' : 'StarGiftAuctionBid') }}
</template>
