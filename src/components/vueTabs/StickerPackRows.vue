<script setup>
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import StickerMedia from '@components/vueTabs/StickerMedia.vue';
import Row from '@/vue/common/layout/Row.vue';

defineProps({
  sets: Array,
  unread: Array,
  group: String,
  mediaControllerFactory: Function,
  t: Function
});
const emit = defineEmits(['open']);

function renderEmojiText(text) {
  return (el) => el?.replaceChildren(wrapEmojiText(text));
}
</script>

<template lang="pug">
Row.stickers-set-row(
  v-for="stickerSet in sets"
  :key="String(stickerSet.id)"
  :data-id="String(stickerSet.id)"
  clickable
  single-line
  :test-id="'stickers-' + group + '-set-' + String(stickerSet.id)"
  @click="emit('open', stickerSet)"
)
  template(#leading="")
    StickerMedia(:set="stickerSet" :controller-factory="mediaControllerFactory" :size="36")
  .stickers-set-title(:ref="renderEmojiText(stickerSet.title)")
  .stickers-set-subtitle {{ t(group === 'emoji' ? 'EmojiCount' : 'Stickers', [stickerSet.count]) }}
    span(v-if="unread?.includes(stickerSet.id)")  • {{ t('Unread') }}
</template>

<style scoped>
.stickers-set-title {
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-snug);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stickers-set-subtitle {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
