<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import backend from '@backend';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Row from '@/vue/common/layout/Row.vue';
import Section from '@/vue/common/layout/Section.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import {formatWalletAmount} from '@/vue/settings/formatWalletAmount';
import {formatNanoton} from '@helpers/paymentsWrapCurrencyAmount';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const submitting = ref(false);
const paymentForm = computed(() => props.popupProps.paymentForm);
const transaction = computed(() => props.popupProps.transaction);
const subscription = computed(() => props.popupProps.subscription);
const chatInvite = computed(() => props.popupProps.chatInvite);
const price = computed(() => {
  if(subscription.value) return subscription.value.price;
  const ton = props.popupProps.ton || paymentForm.value?.invoice?.currency === backend.constants.cryptoCurrency;
  const value = props.popupProps.price;
  const amount = transaction.value ? formatWalletAmount(transaction.value.amount, ton) :
    ton ? formatNanoton(value, 9) : value;
  return amount + (ton ? ' TON' : ' ★');
});
const isReceipt = computed(() => props.popupProps.isReceipt);
const isCancelSubscription = computed(() => subscription.value && !subscription.value.canceled && !subscription.value.canRejoin);
const titleKey = computed(() => {
  if(subscription.value) return 'Stars.Subscription';
  if(chatInvite.value) return 'Stars.Subscribe.Title';
  if(backend.model.payment.isTransactionGift(transaction.value)) return props.popupProps.isOutGift ? 'StarsGiftSent' : 'StarsGiftReceived';
  if(backend.model.payment.isTransactionReaction(transaction.value)) return 'StarsReactionTitle';
  if(isReceipt.value) return 'Stars';
  return 'StarsConfirmPurchaseTitle';
});
const confirmKey = computed(() => {
  if(isReceipt.value) return 'OK';
  if(chatInvite.value) return 'Stars.Subscribe.Button';
  if(subscription.value?.canRejoin) return 'Stars.Subscription.Rejoin';
  if(subscription.value) return subscription.value.canceled ? 'Stars.Subscription.Renew' : 'Stars.Subscription.Cancel';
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
PopupLayout.stars-pay-popup(
  :scrollable="false"
  gap="md"
  data-testid="stars-pay-popup-content"
)
  template(#header="")
    Stack(direction="row" justify="end" full-width)
      Button(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
  Stack(direction="column" align="center" gap="md" full-width)
    .stars-pay-illustration(aria-hidden="true") ⭐
    h2.stars-pay-title {{ t(titleKey) }}
    strong {{ price }}
    p.stars-pay-subtitle(v-if="subscription") {{ subscription.name }} · {{ subscription.status }}
    p(v-if="subscription?.title") {{ subscription.title }}
    p(v-if="subscription?.ended") {{ t('Stars.Subscription.Ended') }}
    p(v-if="subscription?.missingBalance") {{ t('Stars.Subscription.Balance') }}
    p(v-if="transaction?.title || paymentForm?.title") {{ transaction?.title || paymentForm?.title }}
    StateBlock(v-if="popupProps.failed" kind="error" compact :message="t('Error.AnError')")
    Section.stars-pay-details(v-if="transaction" variant="subtle" :padded="false" gap="none")
      Row(compact bordered :title="t('StarsTransactionDate')" :value="new Date(transaction.date * 1000).toLocaleString()")
      Row(v-if="transaction?.id" compact bordered :title="t('StarsTransactionID')" :value="transaction.id")
  template(#footer="")
    Stack(direction="row" justify="center" full-width)
      Button.stars-pay-confirm(
        v-if="!subscription?.expired && !subscription?.ended"
        :variant="isCancelSubscription ? 'danger-solid' : 'primary'"
        size="lg"
        :disabled="submitting"
        :loading="submitting"
        test-id="stars-pay-confirm"
        @click="submit"
      ) {{ t(confirmKey, [price]) }}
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
