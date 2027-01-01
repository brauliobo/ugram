<script setup>
import {computed, ref, toRaw} from 'vue';
import backend from '@backend';
import {AuthAction, AuthErrorKind} from '@backend/contract/auth';
import {formatCurrencyPlain} from '@helpers/paymentsWrapCurrencyAmount';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';

const props = defineProps({step: {type: Object, required: true}});
const {t} = createI18nAdapter();
const busy = ref(false);
const formId = ref();
const failed = ref(false);
const expired = computed(() => props.step.error?.kind === AuthErrorKind.CODE_EXPIRED);
const support = computed(() => 'mailto:' + props.step.supportEmail + '?subject=' + encodeURIComponent(props.step.supportSubject));
const price = computed(() => formatCurrencyPlain(props.step.amount, props.step.currency));

async function pay() {
  busy.value = true;
  failed.value = false;
  try {
    if(!formId.value) {
      const {default: PopupPayment} = await import('@components/popups/payment');
      const inputInvoice = toRaw(props.step.invoice);
      const paymentForm = await backend.payments.getPaymentForm(inputInvoice);
      const popup = await PopupPayment.create({inputInvoice, paymentForm});
      const result = await new Promise((resolve) => popup.addEventListener('finish', resolve));
      if(result !== 'paid') return;
      formId.value = backend.model.payment.formDetails(paymentForm).formId;
    }
    await backend.auth.submit({stepId: props.step.stepId, payload: {formId: formId.value}});
  } catch(error) {
    failed.value = true;
    console.error(error);
  } finally {
    busy.value = false;
  }
}
</script>

<template lang="pug">
div(:class="authStyles.card" data-testid="login-payment" :aria-busy="busy")
  div(:class="mediaStyles.container")
    h1.text-center(:class="mediaStyles.title") {{ t('Login.SmsFee') }}
    p.text-center(:class="mediaStyles.subtitle") {{ t('Login.SmsFeeInfo', [step.days]) }}
  .input-wrapper
    p(v-if="failed || step.error" :class="authStyles.errorLabel" role="alert") {{ t(expired ? 'Login.CodeExpired' : 'Error.AnError') }}
    button.btn-primary.btn-color-primary(
      v-if="backend.supports('payments.checkout') && !expired"
      data-testid="login-payment-pay"
      :disabled="busy"
      @click="pay"
    ) {{ formId ? t('Login.SmsFeeCheck') : t('Login.SmsFeePay', [price]) }}
    button.btn-primary.btn-secondary.btn-primary-transparent.primary(
      :disabled="busy"
      @click="backend.auth.requestAction({stepId: step.stepId, action: AuthAction.CANCEL})"
    ) {{ t('Cancel') }}
    .text-center
      a(:href="support") {{ t('Login.SmsFeeHelp') }}
</template>
