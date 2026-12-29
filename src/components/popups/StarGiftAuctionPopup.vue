<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsGrid from '@/vue/common/DsGrid.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsStack from '@/vue/common/DsStack.vue';
import {formatSystemTimestamp} from '@helpers/date';
import StandardCheckbox from '@/vue/common/StandardCheckbox.vue';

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
  try {
    await props.popupProps.onBid?.(amount.value, hideName.value);
  } finally {
    bidding.value = false;
  }
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
DsPopupLayout.auction-popup(
  :scrollable="false"
  gap="md"
  data-testid="star-gift-auction-popup-content"
)
  template(#header="")
    DsStack.auction-header(direction="column" align="center" gap="sm")
      DsButton.auction-close(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
      .auction-icon(aria-hidden="true") 🎁
      h2.auction-title {{ t('StarGiftAuction') }}
  DsStack(v-if="props.popupProps.loading" direction="column" gap="md" role="status") {{ t('Loading') }}
  DsStack(v-else-if="props.popupProps.error" direction="column" gap="md" role="alert")
    p.auction-hint {{ props.popupProps.error.message || t('Error.AnError') }}
    DsButton(variant="secondary" @click="props.popupProps.onReload?.()") {{ t('Retry') }}
  DsStack(v-else="" direction="column" gap="md")
    h3.auction-gift-title {{ gift.title || gift.slug || t('StarGiftAuction') }}
    DsGrid.auction-details(:columns="2" gap="sm")
      .auction-detail-card(v-if="state.start_date")
        span.auction-detail-label {{ t('Start') }}
        strong.auction-detail-value {{ formatDate(state.start_date) }}
      .auction-detail-card(v-if="state.end_date")
        span.auction-detail-label {{ t('End') }}
        strong.auction-detail-value {{ formatDate(state.end_date) }}
      .auction-detail-card(v-if="state.gifts_left !== undefined")
        span.auction-detail-label {{ t('StarGiftAuctionGiftsLeft') }}
        strong.auction-detail-value {{ state.gifts_left }}
      .auction-detail-card(v-if="userState.bid_amount !== undefined")
        span.auction-detail-label {{ t('StarGiftAuctionCurrentBid') }}
        strong.auction-detail-value ⭐ {{ userState.bid_amount }}
    p.auction-hint(v-if="state.next_round_at") {{ t('StarGiftAuctionNextRound') }}: {{ formatDate(state.next_round_at) }}
    label.auction-field
      span {{ t('StarGiftAuctionBid') }}
      input.auction-input(
        v-model="amount"
        type="number"
        min="1"
        step="1"
        inputmode="numeric"
        :aria-label="t('StarGiftAuctionBid')"
      )
    StandardCheckbox(
      v-model="hideName"
      :label="t('StarGiftAuctionHideName')"
    )
  template(#footer="")
    DsStack(direction="row" justify="end" gap="sm" full-width)
      DsButton(variant="secondary" @click="props.controller.requestClose()") {{ t('Cancel') }}
      DsButton(
        v-if="!props.popupProps.loading && !props.popupProps.error"
        variant="primary"
        :disabled="bidding || !amount"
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
