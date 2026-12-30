<script setup>
import {onBeforeUnmount, shallowRef, watch} from 'vue';
import StickerMedia from '@components/vueTabs/StickerMedia.vue';
import {createManagerAccess} from '@/vue/adapters';

const props = defineProps({
  docId:             {type: [String, Number], required: false},
  emoji:             {type: String, required: false},
  color:             {type: String, required: true},
  size:              {type: Number, required: true},
  dontAnimate:       {type: Boolean, required: false},
  manager:           {type: Object, required: false},
  controllerFactory: {type: Function, required: false}
});

const emit = defineEmits(['fail']);
const emojiManager = props.manager || createManagerAccess().get('appEmojiManager');
const customEmojiDocument = shallowRef();
const loadedDocId = shallowRef();
let requestId = 0;

async function loadDocument() {
  const currentRequest = ++requestId;
  if(props.emoji || !props.docId) {
    customEmojiDocument.value = undefined;
    loadedDocId.value = undefined;
    return;
  }

  const targetDocId = props.docId;
  try {
    const document = await emojiManager.getCustomEmojiDocument(targetDocId);
    if(currentRequest !== requestId)
      return;
    if(!document) {
      customEmojiDocument.value = undefined;
      loadedDocId.value = undefined;
      emit('fail');
      return;
    }
    loadedDocId.value = targetDocId;
    customEmojiDocument.value = document;
  } catch(error) {
    if(currentRequest === requestId) {
      customEmojiDocument.value = undefined;
      loadedDocId.value = undefined;
      emit('fail', error);
    }
  }
}

function handleMediaError(error) {
  if(!props.emoji && customEmojiDocument.value)
    emit('fail', error);
}

watch([() => props.docId, () => props.emoji], () => void loadDocument(), {immediate: true});
onBeforeUnmount(() => requestId++);
</script>

<template lang="pug">
.folders-sidebar__folder-item-animated-icon(:style="{color: `var(--${color})`}")
  span.folders-sidebar__folder-item-native-emoji(v-if="emoji" aria-hidden="true") {{ emoji }}
  StickerMedia(
    v-else-if="customEmojiDocument"
    :key="String(loadedDocId ?? docId)"
    :autoplay="!dontAnimate"
    :controller-factory="controllerFactory"
    :document="customEmojiDocument"
    :loop="!dontAnimate"
    :manager="emojiManager"
    :size="size"
    :text-color="color"
    group="FOLDERS-SIDEBAR"
    @error="handleMediaError"
  )
</template>

<style scoped>
.folders-sidebar__folder-item-animated-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-space-6-5);
  height: var(--ds-space-6-5);
  line-height: var(--ds-leading-none);
}

.folders-sidebar__folder-item-native-emoji {
  font-size: var(--ds-text-2xl);
  line-height: var(--ds-leading-none);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
</style>
