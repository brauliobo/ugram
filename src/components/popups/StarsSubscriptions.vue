<script setup>
import {onMounted, ref} from 'vue';
import backend from '@backend';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import PopupPayment from '@components/popups/payment';
import Row from '@/vue/common/layout/Row.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import Button from '@/vue/common/buttons/Button.vue';

const props = defineProps({t: {type: Function, required: true}});
const items = ref([]);
const offset = ref('');
const loading = ref(false);
const error = ref(false);

async function load(start = '') {
  loading.value = true;
  error.value = false;
  try {
    const result = await backend.payments.getStarsSubscriptions(start);
    const page = backend.model.payment.starsSubscriptionsPage(result);
    const rows = await Promise.all(page.items.map(async(item) => {
      const peer = await backend.peers.get(item.peerId);
      const expired = item.until <= Date.now() / 1000;
      const key = expired ? 'Expired' : item.canceled || item.ended ? 'Expires' : 'Renews';
      const date = new Date(item.until * 1000).toLocaleDateString();
      const price = item.pricing.period === 2592000 ?
        props.t('Stars.Subscription.Fee', [item.pricing.amount + ' ★']) :
        props.t('Stars.Subscription.Period', [item.pricing.amount, item.pricing.period]);
      const name = getPeerDisplayName(peer);
      return {...item, name, price, expired, status: props.t('Stars.Subscriptions.' + key, [date])};
    }));
    items.value = start ? items.value.concat(rows) : rows;
    offset.value = page.nextOffset;
  } catch{
    error.value = true;
  } finally {
    loading.value = false;
  }
}

async function open(subscription) {
  const popup = await PopupPayment.create({subscription, noPaymentForm: true});
  popup.addEventListener('finish', (result) => {
    if(result === 'paid') void load();
  });
}

onMounted(() => load());
</script>

<template lang="pug">
section
  h3 {{ t('Stars.Subscriptions') }}
  Row(
    v-for="item in items"
    :key="item.id"
    compact
    clickable
    :disabled="loading"
    :title="item.title || item.name"
    :subtitle="item.status"
    :value="item.price"
    @click="open(item)"
  )
  StateBlock(v-if="loading" kind="loading" compact :message="t('Loading')")
  StateBlock(v-else-if="error" kind="error" compact :message="t('Error.AnError')")
  StateBlock(v-else-if="!items.length" kind="empty" compact :message="t('Stars.Subscription.Empty')")
  Button(v-if="!loading && (offset || error)" variant="ghost" full-width @click="load(offset)") {{ t(error ? 'Retry' : 'ShowMore') }}
</template>
