<script setup>
import {onMounted, ref, shallowRef} from 'vue';
import backend from '@backend';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Select from '@/vue/common/inputs/Select.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import StarGiftsGrid from '@components/stargifts/StarGiftsGrid.vue';
import {buyGift} from '@components/popups/giftTrade';
import PopupStarGiftInfo from '@components/popups/starGiftInfo';

const props = defineProps({
  giftId: {type: [String, Number], required: true},
  recipientId: {type: [String, Number], required: true},
  onPaid: {type: Function, required: true}
});
const i18n = createI18nAdapter();
const sort = ref('date');
const filters = ref({});
const groups = shallowRef([]);
const items = shallowRef([]);
const next = ref('');
const loading = ref(false);
const failed = ref(false);
const labels = {models: 'StarGiftModel', patterns: 'StarGiftPattern', backdrops: 'StarGiftBackdrop'};
let hash = 0;

async function load(offset = '') {
  if(loading.value) return;
  loading.value = true;
  failed.value = false;
  if(!offset) items.value = [];
  try {
    const result = await backend.payments.getResaleGifts({
      giftId: props.giftId,
      offset,
      sort: sort.value,
      filters: Object.entries(filters.value).filter(([, id]) => id !== '').map(([kind, id]) => ({kind, id})),
      attributesHash: hash
    });
    if(result.attributes) {
      groups.value = result.attributes;
      hash = result.attributesHash;
    }
    items.value = items.value.concat(result.items);
    next.value = result.next;
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}

function open(item) {
  if(item.ownerId === backend.session.peekMyId()) PopupStarGiftInfo.open(item);
  else buyGift(item, props.recipientId, props.onPaid);
}

onMounted(() => load());
</script>

<template lang="pug">
Stack(direction="column" gap="sm" data-testid="gift-market")
  Select(
    v-model="sort"
    :disabled="loading"
    select-test-id="market-sort"
    :options="['Date', 'Price', 'Num'].map(name => ({value: name.toLowerCase(), label: i18n.t('StarGiftResaleSort' + name)}))"
    @change="load()"
  )
  Stack(direction="row" wrap gap="xs")
    Select(
      v-for="group in groups"
      :key="group.kind"
      v-model="filters[group.kind]"
      :disabled="loading"
      :select-test-id="'market-' + group.kind"
      :aria-label="i18n.t(labels[group.kind])"
      :options="[{value: '', label: i18n.t(labels[group.kind])}, ...group.options]"
      @change="load()"
    )
  StarGiftsGrid(v-if="items.length" :items="items" view="resale" :on-click="open")
  StateBlock(v-if="loading" kind="loading" :message="i18n.t('Loading')")
  Button(v-else-if="failed" @click="load(items.length ? next : '')") {{ i18n.t('Retry') }}
  StateBlock(v-else-if="!items.length" kind="empty" :message="i18n.t('StarGiftResaleNothingFound')")
  Button(v-else-if="next" variant="secondary" @click="load(next)") {{ i18n.t('ShowMore') }}
</template>
