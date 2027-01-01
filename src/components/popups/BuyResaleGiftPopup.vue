<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import FloatingStarsBalance from '@components/popups/FloatingStarsBalance.vue';
import {payForGift} from '@components/stargifts/payForGift';
import {formatGiftTon} from '@components/popups/floatingStarsBalance';
import StarGiftTransferPreview from '@components/stargifts/StarGiftTransferPreview.vue';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import {formatCurrencyPlain} from '@helpers/paymentsWrapCurrencyAmount';
import backend from '@backend';
import {BackendErrorKind, InvoiceKind} from '@backend/model';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});

const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const gift = computed(() => props.popupProps.gift || {});
const rawGift = computed(() => gift.value.raw || {});
const isResaleTonOnly = computed(() => backend.model.gift.isResaleTonOnly(rawGift.value));
const recipientId = computed(() => props.popupProps.recipientId);
const ton = ref(gift.value.resellOnlyTon ?? false);
const errorText = ref('');
const submitting = ref(false);
const recipientTitle = ref('');

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const confirmPriceLabel = computed(() => (
  ton.value ?
    formatGiftTon(gift.value.resellPriceTon) :
    formatCurrencyPlain(gift.value.resellPriceStars, backend.constants.virtualCurrency)
));

const bodyPriceLabel = confirmPriceLabel;

const giftDisplayTitle = computed(() => (
  `${rawGift.value.title || ''}\u00a0#${numberThousandSplitter(rawGift.value.num)}`
));

const isOtherRecipient = computed(() => recipientId.value !== backend.session.peekMyId());

const descriptionText = computed(() => t(
  isOtherRecipient.value ? 'StarGiftResaleBuyTextWithRecipient' : 'StarGiftResaleBuyText',
  [giftDisplayTitle.value, bodyPriceLabel.value, isOtherRecipient.value ? recipientTitle.value : '']
));

async function handleConfirm() {
  if(submitting.value) return;
  submitting.value = true;
  try {
    const invoice = backend.model.input.invoice({
      kind: InvoiceKind.STAR_GIFT_RESALE,
      ton: ton.value,
      slug: rawGift.value.slug,
      toPeerId: recipientId.value
    });
    await payForGift(invoice, ton.value ? gift.value.resellPriceTon : gift.value.resellPriceStars, {
      currency: ton.value ? backend.constants.cryptoCurrency : backend.constants.virtualCurrency
    });
    props.popupProps.onFinish();
    props.controller.hide();
  } catch(error) {
    errorText.value = backend.model.error.kind(error) === BackendErrorKind.INSUFFICIENT_FUNDS ?
      t('StarGiftBalanceLow') : error.message || t('Error.AnError');
  } finally {
    submitting.value = false;
  }
}

function handleCancel() {
  props.controller.hide();
}

onMounted(() => {
  i18n.subscribe(() => {
    languageVersion.value++;
  }, lifecycle);
  if(isOtherRecipient.value && recipientId.value) {
    wrapPeerTitle({peerId: recipientId.value, plainText: true}).then((title) => {
      recipientTitle.value = title.textContent;
    }).catch(() => errorText.value = t('Error.AnError'));
  }
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
PopupLayout.buy-resale-popup(
  :scrollable="false"
  gap="md"
  data-testid="buy-resale-gift-popup-content"
)
  FloatingStarsBalance(extra-class="buy-resale-balance" :ton="ton")
  Stack(direction="column" align="center" gap="md" full-width)
    p.buy-resale-only-ton(v-if="isResaleTonOnly") {{ t('StarGiftResaleOnlyTon') }}
    Stack.buy-resale-tabs(v-else-if="gift.resellPriceTon && gift.resellPriceStars" direction="row" gap="xs" align="center" role="tablist")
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
    StarGiftTransferPreview.buy-resale-graph(:gift="gift" :recipient="recipientId")
    Stack.buy-resale-copy(direction="column" gap="sm" full-width)
      h3.buy-resale-title {{ t('ConfirmPayment') }}
      p.buy-resale-text {{ descriptionText }}
    p(v-if="errorText" role="alert") {{ errorText }}
  template(#footer="")
    Stack.buy-resale-buttons(direction="row" justify="between" gap="sm" full-width)
      Button(
        variant="ghost"
        :disabled="submitting"
        test-id="buy-resale-cancel"
        @click="handleCancel"
      ) {{ t('Cancel') }}
      Button(
        variant="primary"
        :disabled="submitting || (isOtherRecipient && !recipientTitle)"
        :loading="submitting"
        test-id="buy-resale-confirm"
        @click="handleConfirm"
      ) {{ t('StarGiftResaleBuyConfirm', [confirmPriceLabel]) }}
</template>

<style scoped>
.buy-resale-popup {
  position: relative;
}

:deep(.buy-resale-balance) {
  left: var(--ds-pct-50);
  top: calc(var(--ds-space-4) * -1);
  transform: translate(var(--ds-pct-neg-50), -100%);
}

.buy-resale-only-ton {
  margin: var(--ds-space-3-5) 0 0;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-xl);
  line-height: var(--ds-leading-relaxed);
  text-align: center;
}

.buy-resale-tabs {
  width: fit-content;
  margin-top: var(--ds-space-2);
  padding: var(--ds-space-1);
  border-radius: var(--ds-radius-pill);
  background: var(--background-color);
}

.buy-resale-tab {
  border: 0;
  border-radius: var(--ds-radius-pill);
  padding: var(--ds-space-1-5) var(--ds-space-3-5);
  background: transparent;
  color: var(--secondary-text-color);
  font-size: var(--type-body-size);
  line-height: var(--type-body-leading);
  font-weight: var(--ds-weight-medium);
  cursor: pointer;
}

.buy-resale-tab.is-active {
  background: var(--primary-color);
  color: var(--surface-color);
}

.buy-resale-graph {
  margin-top: var(--ds-space-3);
}

.buy-resale-copy {
  padding-inline: var(--ds-space-4);
}

.buy-resale-title {
  margin: var(--ds-space-2) 0 0;
  font-size: var(--ds-text-2xl);
  line-height: var(--ds-leading-heading);
  font-weight: var(--ds-weight-medium);
}

.buy-resale-text {
  margin: 0;
  line-height: var(--ds-leading-relaxed);
}

.buy-resale-buttons {
  padding: 0 var(--ds-space-4) var(--ds-space-3);
}
</style>
