<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const model = props.popupProps.model;
const i18n = createI18nAdapter();
const snapshot = ref(model.getSnapshot());
let unsubscribe;
const title = computed(() => `${snapshot.value.title || ''}${snapshot.value.test ? ' (Test)' : ''}`);
const canSubmit = computed(() => !snapshot.value.loading && (!snapshot.value.terms || snapshot.value.termsAccepted));
function t(key, args) { return i18n.t(key, args); }
function selectTip(amount) { model.setTip(snapshot.value.tipAmount === amount ? 0 : amount); }

onMounted(() => unsubscribe = model.subscribe((next) => snapshot.value = next));
onBeforeUnmount(() => { unsubscribe?.(); i18n.dispose?.(); });
</script>

<template lang="pug">
header.popup-header(data-testid="payment-checkout-header")
  button.popup-close.btn-icon(type="button" :aria-label="t('Close')" :disabled="snapshot.loading" @click="props.controller.requestClose()")
    span.tgico(aria-hidden="true") {{ getIconContent('close') }}
  h2.popup-title {{ title || t('PaymentCheckout') }}
.popup-body.payment-checkout-body(data-testid="payment-checkout-popup-content")
  .payment-item
    .payment-item-details
      .payment-item-details-lines
        .payment-item-details-lines-title {{ snapshot.title }}
        .payment-item-details-lines-description {{ snapshot.description }}
        .payment-item-details-lines-bot-name {{ snapshot.providerTitle }}
    .payment-item-prices
      .payment-item-prices-price(v-for="price in snapshot.prices" :key="price.label")
        span {{ price.label }}
        span {{ price.amount }}
      .payment-item-prices-price.payment-item-tips-input-row(v-if="snapshot.tips.length || snapshot.receipt")
        span {{ t(snapshot.receipt ? 'PaymentTip' : 'PaymentTipOptional') }}
        input.payment-item-tips-input(type="tel" inputmode="numeric" :value="snapshot.tipAmount" :disabled="snapshot.receipt" @input="model.setTip($event.target.value)")
      .payment-item-tips(v-if="snapshot.tips.length")
        button.payment-item-tips-tip(v-for="tip in snapshot.tips" :key="tip.amount" type="button" :class="{active: snapshot.tipAmount === tip.amount}" @click="selectTip(tip.amount)") {{ tip.label }}
      .payment-item-prices-price.is-total
        span {{ t('PaymentTransactionTotal') }}
        span {{ snapshot.total }}
  hr
  .payment-checkout-rows
    button.payment-item-row.row(v-for="row in snapshot.rows" :key="row.key" type="button" :disabled="!row.action" @click="model.action(row.action)")
      span.row-media.tgico(aria-hidden="true") {{ getIconContent(row.icon || 'info') }}
      span.row-content
        strong.row-title {{ row.title }}
        small.row-subtitle(v-if="row.subtitle") {{ row.subtitle }}
  Checkbox.payment-checkout-terms(
    v-if="snapshot.terms"
    :checked="snapshot.termsAccepted"
    :label="t('Payments.Terms.Accept', [snapshot.providerTitle])"
    @change="model.setTermsAccepted($event)"
  )
  p.popup-native-error(v-if="snapshot.error" role="alert") {{ snapshot.error }}
button.payment-item-pay.btn-primary(type="button" :disabled="!canSubmit" data-testid="payment-checkout-submit" @click="model.submit()") {{ snapshot.payLabel || t('PaymentInfo.Done') }}
</template>

<style scoped>
.payment-checkout-body { padding: 0 var(--ds-space-2) var(--ds-space-3); }
.payment-checkout-body > hr { margin: var(--ds-space-2) 0; }
.payment-checkout-rows { display: grid; gap: var(--ds-space-1); }
.payment-checkout-rows .payment-item-row { display: grid; grid-template-columns: var(--ds-space-10) minmax(0, 1fr); align-items: center; width: 100%; text-align: start; }
.payment-checkout-rows .row-media { display: grid; place-items: center; font-size: var(--ds-text-2xl); }
.payment-checkout-rows .row-content { display: grid; gap: var(--ds-space-0-5); min-width: 0; }
.payment-checkout-rows .row-title, .payment-checkout-rows .row-subtitle { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.payment-checkout-rows .row-subtitle { color: var(--secondary-text-color); font-size: var(--type-secondary-size); line-height: var(--type-secondary-leading); }
.payment-item-tips-input-row { align-items: center; }
.payment-item-tips-input { min-width: var(--ds-space-16); max-width: var(--ds-size-112); text-align: end; }
.payment-checkout-terms { display: flex; gap: var(--ds-space-2); align-items: flex-start; margin: var(--ds-space-3) var(--ds-space-2) 0; font-size: var(--type-secondary-size); line-height: var(--type-secondary-leading); }
.payment-checkout-terms input { flex: 0 0 auto; margin-top: var(--ds-space-0-5); }
</style>
