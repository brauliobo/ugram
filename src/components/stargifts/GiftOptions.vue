<script setup>
import {ref, shallowRef} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';

const props = defineProps({title: {type: String, required: true}, load: {type: Function, required: true}});
const i18n = createI18nAdapter();
const loading = ref(false);
const open = ref(false);
const failed = ref(false);
const items = shallowRef([]);

async function toggle() {
  if(loading.value) return;
  open.value = !open.value;
  if(!open.value) return;
  loading.value = true;
  failed.value = false;
  try {
    items.value = await props.load();
  } catch(_error) {
    open.value = false;
    failed.value = true;
  } finally {
    loading.value = false;
  }
}
</script>

<template lang="pug">
Stack(gap="xs")
  Button(variant="ghost" :aria-expanded="open" :loading="loading" @click="toggle") {{ i18n.t(props.title) }}
  StateBlock(v-if="failed" kind="error" :message="i18n.t('Error.AnError')")
  template(v-else-if="open && !loading")
    StateBlock(v-if="!items.length" kind="empty" :message="i18n.t('NoResults')")
    slot(v-else="" :items="items")
</template>
