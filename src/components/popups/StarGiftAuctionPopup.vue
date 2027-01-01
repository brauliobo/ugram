<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import backend from '@backend';
import {createI18nAdapter} from '@/vue/adapters';
import GiftOptions from '@components/stargifts/GiftOptions.vue';
import GiftAttributes from '@components/stargifts/GiftAttributes.vue';
import Button from '@/vue/common/buttons/Button.vue';
import Grid from '@/vue/common/layout/Grid.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import {formatSystemTimestamp} from '@helpers/date';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const amount = ref('');
const hideName = ref(false);
const paymentError = ref('');
const bidding = ref(false);
const details = computed(() => backend.model.gift.auctionStateDetails(props.popupProps.result));
const gift = computed(() => details.value?.gift?.raw || details.value?.gift);
const state = computed(() => details.value?.state);
const userState = computed(() => details.value?.userState);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function formatDate(timestamp) {
  return timestamp ? formatSystemTimestamp(timestamp) : '';
}

async function submit() {
  if(bidding.value)
    return;
  bidding.value = true;
  paymentError.value = '';
  try {
    await props.popupProps.onBid(amount.value, hideName.value);
    amount.value = '';
  } catch(error) {
    paymentError.value = error.message || t('Error.AnError');
  } finally {
    bidding.value = false;
  }
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
PopupLayout.auction-popup(
  scrollable
  gap="md"
  data-testid="star-gift-auction-popup-content"
)
  template(#header="")
    Stack.auction-header(direction="column" align="center" gap="sm")
      Button.auction-close(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
      .auction-icon(aria-hidden="true") 🎁
      h2.auction-title {{ t('StarGiftAuction') }}
  Stack(v-if="props.popupProps.loading" direction="column" gap="md" role="status") {{ t('Loading') }}
  Stack(v-else-if="props.popupProps.error" direction="column" gap="md" role="alert")
    p.auction-hint {{ props.popupProps.error.message || t('Error.AnError') }}
    Button(variant="secondary" @click="props.popupProps.onReload?.()") {{ t('Retry') }}
  Stack(v-else-if="details" direction="column" gap="md")
    h3.auction-gift-title {{ gift?.title || gift?.slug || t('StarGiftAuction') }}
    Grid.auction-details(:columns="2" gap="sm")
      .auction-detail-card(v-if="state.startDate")
        span.auction-detail-label {{ t('Start') }}
        strong.auction-detail-value {{ formatDate(state.startDate) }}
      .auction-detail-card(v-if="state.endDate")
        span.auction-detail-label {{ t('End') }}
        strong.auction-detail-value {{ formatDate(state.endDate) }}
      .auction-detail-card(v-if="state.giftsLeft !== undefined")
        span.auction-detail-label {{ t('StarGiftAuctionGiftsLeft') }}
        strong.auction-detail-value {{ state.giftsLeft }}
      .auction-detail-card(v-if="userState?.bidAmount !== undefined")
        span.auction-detail-label {{ t('StarGiftAuctionCurrentBid') }}
        strong.auction-detail-value ⭐ {{ userState.bidAmount }}
    p.auction-hint(v-if="state.nextRoundAt") {{ t('StarGiftAuctionNextRound') }}: {{ formatDate(state.nextRoundAt) }}
    GiftOptions(v-if="userState.acquired" title="StarGiftAuctionWon" :load="() => backend.payments.getAuctionWinnings(gift.id)")
      template(#default="{items}")
        p(v-for="item in items" :key="item.round + '-' + item.number") {{ item.number ? '#' + item.number : t('StarGiftAuctionRound', [item.round]) }} · {{ formatDate(item.date) }} · {{ t('StarsCount', [+item.amount]) }}
    GiftAttributes(:gift-id="gift.id")
    p(v-if="paymentError" role="alert") {{ paymentError }}
    label.auction-field(v-if="!state.finished")
      span {{ t('StarGiftAuctionBid') }}
      strong(v-if="amount") {{ t('StarsCount', [+amount]) }}
      input.auction-input(
        v-model="amount"
        type="number"
        :min="state.minBid"
        step="1"
        inputmode="numeric"
        :aria-label="t('StarGiftAuctionBid')"
      )
    Checkbox(
      v-if="!state.finished"
      v-model="hideName"
      :label="t('StarGiftAuctionHideName')"
    )
  template(#footer="")
    Stack(direction="row" justify="end" gap="sm" full-width)
      Button(variant="secondary" @click="props.controller.requestClose()") {{ t('Cancel') }}
      Button(
        v-if="!props.popupProps.loading && !props.popupProps.error && !state.finished"
        variant="primary"
        :disabled="bidding || !Number.isSafeInteger(+amount) || +amount < +state.minBid"
        :loading="bidding"
        @click="submit"
      ) {{ t(bidding ? 'Loading' : 'StarGiftAuctionBid') }}
</template>

<style scoped>
.auction-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  padding: var(--ds-space-4);
  border-radius: var(--ds-radius-xl);
  background: var(--background-color);
}

.auction-header {
  position: relative;
}

.auction-close {
  position: absolute;
  top: 0;
  left: 0;
}

.auction-icon {
  display: grid;
  place-items: center;
  width: var(--ds-space-10);
  height: var(--ds-space-10);
  border-radius: var(--ds-radius-round);
  background: var(--surface-color);
  font-size: var(--ds-text-2xl);
}

.auction-title,
.auction-gift-title,
.auction-hint {
  margin: 0;
}

.auction-title {
  text-align: center;
  font-size: var(--ds-text-2xl);
}

.auction-detail-card {
  display: grid;
  gap: var(--ds-space-1);
  padding: var(--ds-space-2-5);
  border-radius: var(--ds-radius-md-lg);
  background: var(--surface-color);
}

.auction-detail-label {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-base);
}

.auction-detail-value {
  font-weight: var(--ds-weight-semibold);
}

.auction-hint {
  color: var(--secondary-text-color);
}

.auction-field {
  display: grid;
  gap: var(--ds-space-1-5);
}

.auction-input {
  border: var(--ds-border);
  border-radius: var(--ds-radius-md);
  padding: var(--ds-space-2-5);
  color: inherit;
  background: var(--surface-color);
  font: inherit;
}
</style>
