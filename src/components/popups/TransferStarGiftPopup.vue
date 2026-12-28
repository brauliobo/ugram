<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {STARS_CURRENCY, TON_CURRENCY} from '@appManagers/constants';
import {getCollectibleName} from '@appManagers/utils/gifts/getCollectibleName';
import FloatingStarsBalance from '@components/popups/FloatingStarsBalance.vue';
import {computeAfterCommission} from '@components/popups/floatingStarsBalance';
import StarGiftTransferPreview from '@components/stargifts/StarGiftTransferPreview.vue';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import paymentsWrapCurrencyAmount, {formatNanoton} from '@helpers/paymentsWrapCurrencyAmount';
import {useAppConfig} from '@stores/appState';
import styles from '@components/popups/transferStarGift.module.scss';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});

const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const recipientName = ref('');
const submitting = ref(false);
const appConfig = useAppConfig();

const gift = computed(() => props.popupProps.gift || {});
const rawGift = computed(() => gift.value.raw || {});
const fromOffer = computed(() => props.popupProps.fromOffer);
const isFreeTransfer = computed(() => (
  !fromOffer.value && Number(gift.value.saved?.transfer_stars ?? '0') === 0
));

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const tableRows = computed(() => {
  const raw = rawGift.value;
  if(raw._ !== 'starGiftUnique') return [];
  const attrs = gift.value.collectibleAttributes || {};
  const rows = [
    {key: 'StarGiftModel', name: attrs.model?.name || '', rarity: attrs.model?.rarity},
    {key: 'StarGiftBackdrop', name: attrs.backdrop?.name || '', rarity: attrs.backdrop?.rarity},
    {key: 'StarGiftPattern', name: attrs.pattern?.name || '', rarity: attrs.pattern?.rarity}
  ];
  if(raw.value_amount) {
    rows.push({
      key: 'StarGiftValue',
      name: `~${paymentsWrapCurrencyAmount(raw.value_amount, raw.value_currency)}`
    });
  }
  return rows;
});

const popupText = computed(() => {
  const collectibleName = getCollectibleName(rawGift.value);
  if(fromOffer.value) {
    const price = fromOffer.value.price;
    const isTon = price._ === 'starsTonAmount';
    const amount = isTon ?
      t('SuggestedPosts.TONAmount', [formatNanoton(price.amount, 2)]) :
      t('Stars', [numberThousandSplitterForStars(price.amount)]);
    const after = computeAfterCommission(price.amount, isTon, appConfig);
    const amountAfterCommission = isTon ?
      t('SuggestedPosts.TONAmount', [after]) :
      t('Stars', [numberThousandSplitterForStars(after)]);
    return t('StarGiftOffer.AcceptOfferText', [
      collectibleName,
      recipientName.value,
      amount,
      amountAfterCommission
    ]);
  }
  return t(
    isFreeTransfer.value ? 'StarGiftConfirmFreeTransferText' : 'StarGiftConfirmTransferPopupText',
    [
      collectibleName,
      recipientName.value,
      t('Stars', [numberThousandSplitterForStars(gift.value.saved?.transfer_stars ?? 0)])
    ]
  );
});

const submitButtonText = computed(() => {
  if(fromOffer.value) {
    const isTon = fromOffer.value.price._ === 'starsTonAmount';
    return t('StarGiftOffer.AcceptOfferButton', [
      paymentsWrapCurrencyAmount(fromOffer.value.price.amount, isTon ? TON_CURRENCY : STARS_CURRENCY)
    ]);
  }
  if(isFreeTransfer.value) {
    return t('StarGiftTransferFull');
  }
  return t('StarGiftTransferFullFor', [
    paymentsWrapCurrencyAmount(gift.value.saved?.transfer_stars, STARS_CURRENCY)
  ]);
});

async function handleSubmit() {
  if(submitting.value) return;
  submitting.value = true;
  try {
    const result = await props.popupProps.onSubmit?.();
    if(result !== false) {
      props.controller.hide();
    }
  } finally {
    submitting.value = false;
  }
}

function handleCancel() {
  props.popupProps.onCancel?.();
  props.controller.hide();
}

onMounted(() => {
  i18n.subscribe(() => {
    languageVersion.value++;
  }, lifecycle);
  if(props.popupProps.recipient) {
    wrapPeerTitle({peerId: props.popupProps.recipient, onlyFirstName: true, plainText: true}).then((title) => {
      recipientName.value = typeof title === 'string' ? title : (title?.textContent || '');
    }).catch(() => {});
  }
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
FloatingStarsBalance(:extra-class="styles.starsBalance")
.popup-body(data-testid="transfer-star-gift-popup-content")
  StarGiftTransferPreview(:class="styles.graph" :gift="gift" :recipient="props.popupProps.recipient")
  p(:class="styles.text") {{ popupText }}
  div(v-if="tableRows.length" :class="styles.table")
    dl.transfer-gift-table
      .transfer-gift-row(v-for="row in tableRows" :key="row.key")
        dt {{ t(row.key) }}
        dd
          span {{ row.name }}
          span.transfer-gift-rarity(v-if="row.rarity") {{ row.rarity }}
.popup-buttons(:class="styles.buttons")
  button.popup-button.btn.primary(
    type="button"
    :disabled="submitting"
    data-testid="transfer-gift-confirm"
    @click="handleSubmit"
  ) {{ submitButtonText }}
  button.popup-button.btn.primary.is-cancel(
    type="button"
    data-testid="transfer-gift-cancel"
    @click="handleCancel"
  ) {{ t('Cancel') }}
</template>

<style scoped>
.transfer-gift-table {
  display: grid;
  margin: 0;
  border: 1px solid var(--border-color);
  border-radius: var(--ds-radius-md, var(--ds-radius-lg));
  overflow: hidden;
}

.transfer-gift-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-3, var(--ds-space-3));
  padding: var(--ds-space-2, var(--ds-space-2)) var(--ds-space-3, var(--ds-space-3));
  border-bottom: 1px solid var(--border-color);
}

.transfer-gift-row:last-child {
  border-bottom: 0;
}

.transfer-gift-row dt {
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size, var(--ds-text-md));
}

.transfer-gift-row dd {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2, var(--ds-space-1-5));
  margin: 0;
  font-size: var(--type-caption-size, var(--ds-text-md));
  font-weight: 500;
}

.transfer-gift-rarity {
  padding: var(--ds-space-0-5) var(--ds-space-1-5);
  border-radius: var(--ds-radius-pill);
  background: var(--light-secondary-text-color);
  color: var(--primary-color);
  font-size: var(--ds-text-xs);
}
</style>
