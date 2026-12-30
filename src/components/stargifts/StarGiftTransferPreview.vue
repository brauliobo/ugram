<script setup>
import {onBeforeUnmount, onMounted, ref, useAttrs} from 'vue';
import Icon from '@/vue/common/display/Icon.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import {AvatarNew} from '@components/avatarNew';
import wrapSticker from '@components/wrappers/sticker';
import {getMiddleware} from '@helpers/middleware';
import StarGiftBackdrop from '@components/stargifts/StarGiftBackdrop.vue';

const props = defineProps({
  avatarFactory: {type: Function, default: undefined},
  gift: {type: Object, required: true},
  recipient: {type: [Number, Object, String], required: true}
});
const attrs = useAttrs();
const stickerMount = ref();
const recipientMount = ref();
const middlewareHelper = getMiddleware();
let recipientAvatar;

onMounted(() => {
  const document = props.gift.collectibleAttributes?.model?.document;
  if(document && stickerMount.value) {
    void wrapSticker({
      doc: document,
      div: stickerMount.value,
      middleware: middlewareHelper.get(),
      width: 48,
      height: 48,
      play: true,
      loop: true,
      withoutPreloader: true
    });
  }
  if(recipientMount.value) {
    const createAvatar = props.avatarFactory || AvatarNew;
    recipientAvatar = createAvatar({peerId: props.recipient, size: 60, middleware: middlewareHelper.get()});
  }
  if(recipientAvatar)
    recipientMount.value.append(recipientAvatar.element);
});

onBeforeUnmount(() => {
  recipientAvatar?.dispose?.();
  middlewareHelper.destroy();
});
</script>

<template lang="pug">
Stack.stargift-transfer-preview(
  direction="row"
  align="center"
  justify="center"
  gap="sm"
  :class="attrs.class"
  data-testid="stargift-transfer-preview"
)
  .stargift-transfer-gift-wrap
    StarGiftBackdrop(
      :backdrop="props.gift.collectibleAttributes?.backdrop"
      :pattern-emoji="props.gift.collectibleAttributes?.pattern?.document"
      :small="true"
      canvas-class="stargift-transfer-canvas"
    )
    span.media-sticker-wrapper.stargift-transfer-sticker(ref="stickerMount")
  Icon.stargift-transfer-arrow(name="next" size="xl" muted)
  span(ref="recipientMount")
</template>

<style scoped>
.stargift-transfer-gift-wrap {
  position: relative;
  width: var(--ds-space-15);
  height: var(--ds-space-15);
  border-radius: var(--ds-radius-lg);
  overflow: hidden;
}

.stargift-transfer-sticker {
  position: absolute;
  inset: var(--ds-space-1-5);
  z-index: 1;
}

:deep(.stargift-transfer-canvas) {
  width: var(--ds-space-13) !important;
  height: var(--ds-space-13) !important;
  top: var(--ds-space-1-5);
}

.stargift-transfer-arrow {
  opacity: var(--ds-opacity-disabled);
}
</style>
