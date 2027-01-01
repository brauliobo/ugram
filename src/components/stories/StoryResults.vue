<script setup>
import {onMounted, ref, shallowRef} from 'vue';
import Button from '@/vue/common/buttons/Button.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import {i18n} from '@lib/langPack';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import backend from '@backend';

const props = defineProps({
  load: {type: Function, required: true},
  open: {type: Function, required: true}
});
const rows = shallowRef([]);
const loading = ref(false);
const failed = ref(false);
const offset = ref('');

async function load() {
  loading.value = true;
  failed.value = false;
  try {
    const page = await props.load(offset.value);
    rows.value = rows.value.concat(page.entries);
    offset.value = page.nextOffset;
  } catch{
    failed.value = true;
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template lang="pug">
.story-results
  button.btn-menu-item.story-result(v-for="row in rows" :key="row.peerId + ':' + (row.story ? 's' + row.story.id : 'm' + row.messageId)" type="button" @click="props.open(row)")
    strong {{ getPeerDisplayName(backend.peers.peek(row.peerId)) }}
    span {{ row.story ? row.story.caption || i18n('Story').textContent : row.text || i18n('Story').textContent }}
  StateBlock(v-if="loading" kind="loading" compact :message="i18n('Loading').textContent")
  StateBlock(v-else-if="failed" kind="error" compact :message="i18n('Error.AnError').textContent" :action-label="i18n('Retry').textContent" @action="load")
  StateBlock(v-else-if="!rows.length" kind="empty" compact :message="i18n('NoResult').textContent")
  Button(v-else-if="offset" variant="subtle" @click="load") {{ i18n('More').textContent }}
</template>

<style scoped>
.story-results { overflow: auto; max-height: 65vh; }
.story-result { display: flex; gap: var(--ds-space-3); width: 100%; }
.story-result span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
</style>
