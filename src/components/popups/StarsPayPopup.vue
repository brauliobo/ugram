<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import formatStarsAmount from '@appManagers/utils/payments/formatStarsAmount';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {getIconContent} from '@components/icon';
import styles from './starsPayPopup.module.scss';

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

const closeIcon = getIconContent('close');
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="stars-pay-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
  div(:class="styles.illustration" aria-hidden="true") ⭐
  h2(:class="styles.title") {{ t(titleKey) }}
  p(:class="styles.subtitle") {{ t(isReceipt ? 'Stars.TransactionTOS' : 'StarsConfirmPurchaseText', [numberThousandSplitterForStars(amount)]) }}
  dl(v-if="transaction || subscription" :class="styles.details")
    div
      dt {{ t('StarsTransactionDate') }}
      dd {{ transaction?.date || subscription?.until_date || '' }}
    div(v-if="transaction?.id")
      dt {{ t('StarsTransactionID') }}
      dd {{ transaction.id }}
  button.btn-primary(type="button" :class="{danger: subscription && !subscription.pFlags?.canceled}" :disabled="submitting" data-testid="stars-pay-confirm" @click="submit") {{ t(confirmKey, [numberThousandSplitterForStars(amount)]) }}
</template>
