<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import useObservableSnapshot from '@/vue/composables/useObservableSnapshot';
import Button from '@/vue/common/buttons/Button.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Row from '@/vue/common/layout/Row.vue';
import Section from '@/vue/common/layout/Section.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import backend from '@backend';
import {CurrencyAmountKind} from '@backend/model';
import FloatingStarsBalance from '@components/popups/FloatingStarsBalance.vue';
import {computeAfterCommission} from '@components/popups/floatingStarsBalance';
import StarGiftTransferPreview from '@components/stargifts/StarGiftTransferPreview.vue';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {formatCurrencyPlain, formatNanoton} from '@helpers/paymentsWrapCurrencyAmount';
import {limitsSource} from '@stores/sessionConfig';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});

const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const recipientName = ref('');
const submitting = ref(false);
const limitsSnapshot = useObservableSnapshot(limitsSource);

const gift = computed(() => props.popupProps.gift || {});
const rawGift = computed(() => gift.value.raw);
const rawDetails = computed(() => backend.model.gift.details(rawGift.value));
const savedDetails = computed(() => backend.model.gift.savedDetails(gift.value.saved));
const fromOffer = computed(() => props.popupProps.fromOffer);
const isFreeTransfer = computed(() => (
  !fromOffer.value && Number(savedDetails.value?.transferStars ?? '0') === 0
));

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const tableRows = computed(() => {
  const raw = rawGift.value;
  if(!backend.model.gift.isUnique(raw)) return [];
  const attrs = gift.value.collectibleAttributes || {};
  const rows = [
    {key: 'StarGiftModel', name: attrs.model?.name || '', rarity: attrs.model?.rarity},
    {key: 'StarGiftBackdrop', name: attrs.backdrop?.name || '', rarity: attrs.backdrop?.rarity},
    {key: 'StarGiftPattern', name: attrs.pattern?.name || '', rarity: attrs.pattern?.rarity}
  ];
  const value = rawDetails.value?.value;
  if(value?.amount) {
    rows.push({
      key: 'StarGiftValue',
      name: `~${formatCurrencyPlain(value.amount, value.currency)}`
    });
  }
  return rows;
});

const popupText = computed(() => {
  const collectibleName = rawGift.value ? backend.model.gift.collectibleName(rawGift.value) : '';
  if(fromOffer.value) {
    const price = fromOffer.value.price;
    const isTon = backend.model.payment.amountKind(price) === CurrencyAmountKind.TON;
    const amount = isTon ?
      t('SuggestedPosts.TONAmount', [formatNanoton(price.amount, 2)]) :
      t('Stars', [numberThousandSplitterForStars(price.amount)]);
    const after = computeAfterCommission(price.amount, isTon, limitsSnapshot.value);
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
      t('Stars', [numberThousandSplitterForStars(savedDetails.value?.transferStars ?? 0)])
    ]
  );
});

const submitButtonText = computed(() => {
  if(fromOffer.value) {
    const isTon = backend.model.payment.amountKind(fromOffer.value.price) === CurrencyAmountKind.TON;
    return t('StarGiftOffer.AcceptOfferButton', [
      formatCurrencyPlain(fromOffer.value.price.amount, isTon ? backend.constants.cryptoCurrency : backend.constants.virtualCurrency)
    ]);
  }
  if(isFreeTransfer.value) {
    return t('StarGiftTransferFull');
  }
  return t('StarGiftTransferFullFor', [
    formatCurrencyPlain(savedDetails.value?.transferStars, backend.constants.virtualCurrency)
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
PopupLayout.transfer-gift-popup(
  :scrollable="false"
  gap="md"
)
  FloatingStarsBalance(extra-class="transfer-gift-balance")
  Stack.transfer-gift-body(
    direction="column"
    align="center"
    gap="md"
    full-width
    data-testid="transfer-star-gift-popup-content"
  )
    StarGiftTransferPreview.transfer-gift-graph(:gift="gift" :recipient="props.popupProps.recipient")
    p.transfer-gift-text {{ popupText }}
    Section.transfer-gift-table(v-if="tableRows.length" variant="subtle" :padded="false" gap="none")
      Row(
        v-for="row in tableRows"
        :key="row.key"
        compact
        bordered
        :title="t(row.key)"
      )
        template(#trailing="")
          span.transfer-gift-value {{ row.name }}
          span.transfer-gift-rarity(v-if="row.rarity") {{ row.rarity }}
  template(#footer="")
    Stack.transfer-gift-buttons(direction="row" justify="between" gap="sm" full-width)
      Button(
        variant="ghost"
        test-id="transfer-gift-cancel"
        @click="handleCancel"
      ) {{ t('Cancel') }}
      Button(
        variant="primary"
        :disabled="submitting"
        :loading="submitting"
        test-id="transfer-gift-confirm"
        @click="handleSubmit"
      ) {{ submitButtonText }}
</template>

<style scoped>
.transfer-gift-popup {
  position: relative;
}

:deep(.transfer-gift-balance) {
  left: var(--ds-pct-50);
  top: calc(var(--ds-space-4) * -1);
  transform: translate(var(--ds-pct-neg-50), -100%);
}

.transfer-gift-body {
  padding-inline: var(--ds-space-4);
}

.transfer-gift-graph {
  margin-top: var(--ds-space-6);
}

.transfer-gift-text {
  margin: 0;
  text-align: center;
  text-wrap: balance;
}

.transfer-gift-table {
  border: var(--ds-border);
}

.transfer-gift-value {
  font-size: var(--type-body-size);
  line-height: var(--type-body-leading);
  font-weight: var(--ds-weight-medium);
}

.transfer-gift-rarity {
  padding: var(--ds-space-0-5) var(--ds-space-1-5);
  border-radius: var(--ds-radius-pill);
  background: var(--light-secondary-text-color);
  color: var(--primary-color);
  font-size: var(--ds-text-xs);
}

.transfer-gift-buttons {
  padding: 0 var(--ds-space-4) var(--ds-space-4);
}
</style>
