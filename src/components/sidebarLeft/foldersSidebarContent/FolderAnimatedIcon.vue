<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createManagerAccess} from '@/vue/adapters';
import type {MyDocument} from '@appManagers/appDocsManager';
import {getMiddleware} from '@helpers/middleware';
import wrapSingleEmoji from '@lib/richTextProcessor/wrapSingleEmoji';
import wrapSticker from '@components/wrappers/sticker';

const props = defineProps<{
  docId?: DocId,
  emoji?: string,
  color: string,
  size: number,
  dontAnimate?: boolean
}>();

const emit = defineEmits<{
  fail: []
}>();

const element = ref<HTMLDivElement>();
const middleware = getMiddleware();
const emojiManager = createManagerAccess().get('appEmojiManager');
let renderGeneration = 0;

function renderEmoji(emoji: string) {
  if(!element.value) return;
  element.value.append(wrapSingleEmoji(emoji));
}

async function renderDocument(generation: number, docId: DocId, doc: MyDocument | undefined) {
  if(!doc || generation !== renderGeneration || !element.value) {
    if(generation === renderGeneration && !doc) emit('fail');
    return;
  }

  try {
    const result = await wrapSticker({
      doc,
      div: element.value,
      group: 'none',
      width: props.size,
      height: props.size,
      play: !props.dontAnimate,
      loop: !props.dontAnimate,
      withThumb: false,
      middleware: middleware.get(),
      textColor: props.color
    });

    await result.render;
    if(generation !== renderGeneration || doc.id !== docId) return;
  } catch{
    if(generation === renderGeneration) emit('fail');
  }
}

async function renderIcon() {
  const generation = ++renderGeneration;
  middleware.clean();
  element.value?.replaceChildren();

  if(props.emoji) {
    renderEmoji(props.emoji);
    return;
  }

  if(!props.docId) return;

  try {
    const doc = await emojiManager.getCustomEmojiDocument(props.docId);
    await renderDocument(generation, props.docId, doc);
  } catch{
    if(generation === renderGeneration) emit('fail');
  }
}

watch(
  () => [props.docId, props.emoji, props.color, props.size, props.dontAnimate],
  renderIcon,
  {immediate: true}
);

onBeforeUnmount(() => {
  ++renderGeneration;
  middleware.destroy();
});

onMounted(() => {
  void renderIcon();
});
</script>

<template lang="pug">
div.folders-sidebar__folder-item-animated-icon(ref="element")
</template>
