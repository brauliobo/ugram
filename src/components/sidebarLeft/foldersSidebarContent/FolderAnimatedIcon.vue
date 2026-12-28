<script setup vapor>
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
let requestId = 0;

async function loadDocument() {
  const currentRequest = ++requestId;
  customEmojiDocument.value = undefined;
  if(props.emoji || !props.docId)
    return;

  try {
    const document = await emojiManager.getCustomEmojiDocument(props.docId);
    if(currentRequest !== requestId)
      return;
    if(!document) {
      emit('fail');
      return;
    }
    customEmojiDocument.value = document;
  } catch(error) {
    if(currentRequest === requestId)
      emit('fail', error);
  }
}

function handleMediaError(error) {
  if(!props.emoji && customEmojiDocument.value)
    emit('fail', error);
}

watch(() => [props.docId, props.emoji], () => void loadDocument(), {immediate: true});
onBeforeUnmount(() => requestId++);
</script>

<template lang="pug">
.folders-sidebar__folder-item-animated-icon(:style="{color: `var(--${color})`}")
  span.folders-sidebar__folder-item-native-emoji(v-if="emoji" aria-hidden="true") {{ emoji }}
  StickerMedia(
    v-else-if="customEmojiDocument"
    :key="String(docId)"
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
  line-height: 1;
}

.folders-sidebar__folder-item-native-emoji {
  font-size: var(--ds-text-2xl);
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
</style>
