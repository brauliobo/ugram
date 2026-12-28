<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {STARS_CURRENCY, TON_CURRENCY} from '@appManagers/constants';
import FloatingStarsBalance from '@components/popups/FloatingStarsBalance.vue';
import PopupPayment from '@components/popups/payment';
import StarGiftTransferPreview from '@components/stargifts/StarGiftTransferPreview.vue';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import rootScope from '@lib/rootScope';
import styles from '@components/popups/buyResaleGift.module.scss';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});

const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const gift = computed(() => props.popupProps.gift || {});
const rawGift = computed(() => gift.value.raw || {});
const recipientId = computed(() => props.popupProps.recipientId);
const ton = ref(gift.value.resellOnlyTon ?? false);
const submitting = ref(false);
const recipientTitle = ref('');

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const confirmPriceLabel = computed(() => (
  ton.value ?
    paymentsWrapCurrencyAmount(gift.value.resellPriceTon, TON_CURRENCY) :
    paymentsWrapCurrencyAmount(gift.value.resellPriceStars, STARS_CURRENCY)
));

const bodyPriceLabel = computed(() => (
  ton.value ?
    paymentsWrapCurrencyAmount(gift.value.resellPriceTon, TON_CURRENCY, false, false, true) :
    paymentsWrapCurrencyAmount(gift.value.resellPriceStars, STARS_CURRENCY, false, false, true)
));

const giftDisplayTitle = computed(() => (
  `${rawGift.value.title || ''}\u00a0#${numberThousandSplitter(rawGift.value.num)}`
));

const isOtherRecipient = computed(() => recipientId.value !== rootScope.myId);

const descriptionText = computed(() => t(
  isOtherRecipient.value ? 'StarGiftResaleBuyTextWithRecipient' : 'StarGiftResaleBuyText',
  [giftDisplayTitle.value, bodyPriceLabel.value, isOtherRecipient.value ? recipientTitle.value : '']
));

async function handleConfirm() {
  if(submitting.value) return;
  submitting.value = true;
  try {
    const popup = await PopupPayment.create({
      inputInvoice: {
        _: 'inputInvoiceStarGiftResale',
        pFlags: {ton: ton.value ? true : undefined},
        slug: rawGift.value.slug,
        to_id: await rootScope.managers.appPeersManager.getInputPeerById(recipientId.value)
      },
      noShowIfStars: true,
      purpose: 'stargift'
    });
    popup.addEventListener('finish', (result) => {
      if(result === 'paid' || result === 'pending') {
        props.popupProps.onFinish?.(true);
        props.controller.hide();
      }
    });
  } finally {
    submitting.value = false;
  }
}

function handleCancel() {
  props.popupProps.onFinish?.(false);
  props.controller.hide();
}

onMounted(() => {
  i18n.subscribe(() => {
    languageVersion.value++;
  }, lifecycle);
  if(isOtherRecipient.value && recipientId.value) {
    wrapPeerTitle({peerId: recipientId.value, plainText: true}).then((title) => {
      recipientTitle.value = typeof title === 'string' ? title : (title?.textContent || '');
    }).catch(() => {});
  }
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
.popup-body(data-testid="buy-resale-gift-popup-content")
  FloatingStarsBalance(:extra-class="styles.starsBalance" :ton="ton")
  div(v-if="rawGift.pFlags?.resale_ton_only" :class="styles.onlyTon") {{ t('StarGiftResaleOnlyTon') }}
  .buy-resale-tabs(v-else="" role="tablist")
    button.buy-resale-tab(
      type="button"
      role="tab"
      :aria-selected="!ton"
      :class="{'is-active': !ton}"
      data-testid="buy-resale-tab-stars"
      @click="ton = false"
    ) {{ t('StarGiftResalePayInStars') }}
    button.buy-resale-tab(
      type="button"
      role="tab"
      :aria-selected="ton"
      :class="{'is-active': ton}"
      data-testid="buy-resale-tab-ton"
      @click="ton = true"
    ) {{ t('StarGiftResalePayInTon') }}
  StarGiftTransferPreview(:class="styles.graph" :gift="gift" :recipient="recipientId")
  div(:class="styles.title") {{ t('ConfirmPayment') }}
  div(:class="styles.text") {{ descriptionText }}
.popup-buttons
  button.popup-button.btn.primary(
    type="button"
    :disabled="submitting"
    data-testid="buy-resale-confirm"
    @click="handleConfirm"
  ) {{ t('StarGiftResaleBuyConfirm', [confirmPriceLabel]) }}
  button.popup-button.btn.primary.is-cancel(
    type="button"
    data-testid="buy-resale-cancel"
    @click="handleCancel"
  ) {{ t('Cancel') }}
</template>

<style scoped>
.buy-resale-tabs {
  display: inline-flex;
  gap: var(--ds-space-1, var(--ds-space-1));
  padding: var(--ds-space-1, var(--ds-space-1));
  margin-top: var(--ds-space-2, var(--ds-space-2));
  border-radius: var(--ds-radius-pill);
  background: var(--background-color);
}

.buy-resale-tab {
  border: 0;
  border-radius: var(--ds-radius-pill);
  padding: var(--ds-space-2, var(--ds-space-1-5)) var(--ds-space-3, var(--ds-space-3-5));
  background: transparent;
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size, var(--ds-text-md));
  font-weight: 500;
  cursor: pointer;
}

.buy-resale-tab.is-active {
  background: var(--primary-color);
  color: var(--surface-color);
}
</style>
