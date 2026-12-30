<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';
import formatStarsAmount from '@appManagers/utils/payments/formatStarsAmount';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const submitting = ref(false);
const paymentForm = computed(() => props.popupProps.paymentForm);
const transaction = computed(() => props.popupProps.transaction);
const subscription = computed(() => props.popupProps.subscription);
const chatInvite = computed(() => props.popupProps.chatInvite);
const amount = computed(() => {
  if(paymentForm.value) return paymentForm.value.invoice?.prices?.[0]?.amount || 0;
  if(chatInvite.value) return chatInvite.value.subscription_pricing?.amount || 0;
  if(subscription.value) return subscription.value.pricing?.amount || 0;
  return transaction.value ? formatStarsAmount(transaction.value.amount) : 0;
});
const isReceipt = computed(() => props.popupProps.isReceipt);
const isCancelSubscription = computed(() => !!(subscription.value && !subscription.value.pFlags?.canceled));
const titleKey = computed(() => {
  if(subscription.value) return 'Stars.Subscription';
  if(chatInvite.value) return 'Stars.Subscribe.Title';
  if(transaction.value?.pFlags?.gift) return props.popupProps.isOutGift ? 'StarsGiftSent' : 'StarsGiftReceived';
  if(transaction.value?.pFlags?.reaction) return 'StarsReactionTitle';
  if(isReceipt.value) return 'Stars';
  return 'StarsConfirmPurchaseTitle';
});
const confirmKey = computed(() => {
  if(isReceipt.value) return 'OK';
  if(chatInvite.value) return 'Stars.Subscribe.Button';
  if(subscription.value) return subscription.value.pFlags?.canceled ? 'Stars.Subscription.Renew' : 'Stars.Subscription.Cancel';
  return 'Stars.ConfirmPurchaseButton';
});

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function submit() {
  if(submitting.value) return;
  submitting.value = true;
  void props.popupProps.onConfirm?.().finally(() => {
    submitting.value = false;
  });
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
DsPopupLayout.stars-pay-popup(
  :scrollable="false"
  gap="md"
  data-testid="stars-pay-popup-content"
)
  template(#header="")
    DsStack(direction="row" justify="end" full-width)
      DsButton(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
  DsStack(direction="column" align="center" gap="md" full-width)
    .stars-pay-illustration(aria-hidden="true") ⭐
    h2.stars-pay-title {{ t(titleKey) }}
    p.stars-pay-subtitle {{ t(isReceipt ? 'Stars.TransactionTOS' : 'StarsConfirmPurchaseText', [numberThousandSplitterForStars(amount)]) }}
    DsSection.stars-pay-details(v-if="transaction || subscription" variant="subtle" :padded="false" gap="none")
      DsRow(compact bordered :title="t('StarsTransactionDate')" :value="transaction?.date || subscription?.until_date || ''")
      DsRow(v-if="transaction?.id" compact bordered :title="t('StarsTransactionID')" :value="transaction.id")
  template(#footer="")
    DsStack(direction="row" justify="center" full-width)
      DsButton.stars-pay-confirm(
        :variant="isCancelSubscription ? 'danger-solid' : 'primary'"
        size="lg"
        :disabled="submitting"
        :loading="submitting"
        test-id="stars-pay-confirm"
        @click="submit"
      ) {{ t(confirmKey, [numberThousandSplitterForStars(amount)]) }}
</template>

<style scoped>
.stars-pay-popup {
  width: min(var(--ds-size-480), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  padding: var(--ds-space-4);
  border-radius: var(--ds-radius-xl);
  background: var(--surface-color);
  text-align: center;
}

.stars-pay-illustration {
  display: grid;
  place-items: center;
  width: var(--ds-size-112);
  height: var(--ds-size-112);
  border-radius: var(--ds-radius-round);
  background: var(--ds-surface-subtle);
  font-size: var(--ds-text-7xl);
}

.stars-pay-title {
  margin: 0;
  font-size: var(--ds-text-2xl);
}

.stars-pay-subtitle {
  margin: 0 auto;
  max-width: var(--ds-size-384);
  color: var(--secondary-text-color);
  line-height: var(--ds-leading-ratio-normal);
}

.stars-pay-details {
  text-align: start;
}

.stars-pay-confirm {
  min-width: var(--ds-size-192);
}
</style>
