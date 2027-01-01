<script setup>
import backend from '@backend';
import {createI18nAdapter} from '@/vue/adapters';
import {attributeLabels} from '@components/stargifts/attributes';
import GiftOptions from '@components/stargifts/GiftOptions.vue';

const props = defineProps({giftId: {type: [Number, String], required: true}});
const i18n = createI18nAdapter();


async function load() {
  const attributes = await backend.payments.getGiftAttributes(props.giftId);
  return Object.entries(attributes).filter(([, items]) => items.length).map(([kind, items]) => ({
    kind,
    names: items.map((item) => item.name).join(', ')
  }));
}
</script>

<template lang="pug">
GiftOptions(v-if="backend.supports('payments.gifts')" title="StarGiftAttributes" :load="load")
  template(#default="{items}")
    div(v-for="group in items" :key="group.kind")
      strong {{ i18n.t(attributeLabels[group.kind]) }}
      p {{ group.names }}
</template>
