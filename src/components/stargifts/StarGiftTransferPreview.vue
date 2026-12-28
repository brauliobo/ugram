<script setup vapor>
import {onBeforeUnmount, onMounted, ref, useAttrs} from 'vue';
import {getIconContent} from '@components/icon';
import {AvatarNew} from '@components/avatarNew';
import wrapSticker from '@components/wrappers/sticker';
import {getMiddleware} from '@helpers/middleware';
import StarGiftBackdrop from '@components/stargifts/StarGiftBackdrop.vue';
import styles from '@components/stargifts/transferPreview.module.scss';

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
div(:class="[styles.graph, attrs.class]" data-testid="stargift-transfer-preview")
  div(:class="styles.giftWrap")
    StarGiftBackdrop(
      :backdrop="props.gift.collectibleAttributes?.backdrop"
      :pattern-emoji="props.gift.collectibleAttributes?.pattern?.document"
      :small="true"
      :canvas-class="styles.giftBackdropCanvas"
    )
    span(ref="stickerMount" :class="['media-sticker-wrapper', 'stargift-transfer-sticker']")
  span.tgico(aria-hidden="true") {{ getIconContent('next') }}
  span(ref="recipientMount")
</template>

<style scoped>
.stargift-transfer-sticker { position:absolute; inset:var(--ds-space-1-5); z-index:1; }
</style>
