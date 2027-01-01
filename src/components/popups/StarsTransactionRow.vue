<script setup>
import {computed, ref} from 'vue';
import backend from '@backend';
import PopupPayment from '@components/popups/payment';
import Row from '@/vue/common/layout/Row.vue';
import {getStarsTransactionTitleKey} from '@helpers/starsTransactionTitleKey';
import {formatWalletAmount} from '@/vue/settings/formatWalletAmount';

const props = defineProps({
  transaction: {type: Object, required: true},
  peerId: Number,
  ton: Boolean,
  t: {type: Function, required: true}
});
const amount = computed(() => formatWalletAmount(props.transaction.amount, props.ton));
const loading = ref(false);
const error = ref(false);

async function open() {
  if(loading.value) return;
  loading.value = true;
  error.value = false;
  try {
    const transaction = await backend.payments.getStarsTransaction({
      id: props.transaction.id,
      peerId: props.peerId,
      refund: backend.model.payment.isTransactionRefund(props.transaction),
      ton: props.ton
    });
    if(transaction) await PopupPayment.create({transaction, ton: props.ton});
    else error.value = true;
  } catch{
    error.value = true;
  } finally {
    loading.value = false;
  }
}
</script>

<template lang="pug">
Row(
  compact
  clickable
  :disabled="loading"
  @click="open"
  bordered
  :title="transaction.title || t(getStarsTransactionTitleKey(transaction))"
  :subtitle="loading ? t('Loading') : error ? t('Error.AnError') : new Date(transaction.date * 1000).toLocaleString()"
)
  template(#trailing="")
    strong(:class="{incoming: !amount.startsWith('-')}") {{ amount.startsWith('-') ? amount : '+' + amount }}
</template>

<style scoped>
.incoming {
  color: var(--success-color);
}
</style>
