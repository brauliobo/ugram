<script setup>
import {computed} from 'vue';
import Row from '@/vue/common/layout/Row.vue';
import {getStarsTransactionTitleKey} from '@helpers/starsTransactionTitleKey';
import {formatWalletAmount} from '@helpers/formatWalletAmount';

const props = defineProps({
  transaction: {type: Object, required: true},
  ton: Boolean,
  t: {type: Function, required: true}
});
const amount = computed(() => formatWalletAmount(props.transaction.amount, props.ton));
</script>

<template lang="pug">
Row(
  compact
  bordered
  :title="transaction.title || t(getStarsTransactionTitleKey(transaction))"
  :subtitle="new Date(transaction.date * 1000).toLocaleString()"
)
  template(#trailing="")
    strong(:class="{incoming: !amount.startsWith('-')}") {{ amount.startsWith('-') ? amount : '+' + amount }}
</template>

<style scoped>
.incoming {
  color: var(--success-color);
}
</style>
