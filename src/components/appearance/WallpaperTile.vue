<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {AppBackgroundTab} from '@components/vueTabs/chatBackgroundModel';
import {createI18nAdapter} from '@/vue/adapters';

const props = defineProps({item: Object, active: Boolean});
const {t} = createI18nAdapter();
const host = ref();
let tile;
onMounted(() => {
  tile = AppBackgroundTab.addWallPaper(props.item, host.value);
});
onBeforeUnmount(() => tile?.dispose());
</script>

<template lang="pug">
button.tile(ref="host" :aria-label="item.slug || t('ChatBackground')" :aria-pressed="active")
</template>

<style scoped>
.tile {
  position: relative;
  border: 0;
  padding: 0;
  border-radius: var(--ds-radius-md);
  overflow: hidden;
  aspect-ratio: 1;
  cursor: pointer;
}
.tile[aria-pressed=true] { outline: 2px solid var(--primary-color); outline-offset: -2px; }
.tile :deep(.background-item-media) { position: absolute; inset: 0; }
</style>
