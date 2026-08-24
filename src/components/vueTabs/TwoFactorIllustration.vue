<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue';
import type {LottieAssetName} from '@lib/lottie/lottieLoader';
import lottieLoader from '@lib/lottie/lottieLoader';
import wrapStickerEmoji from '@components/wrappers/stickerEmoji';

const props = withDefaults(defineProps<{
  kind: 'lock' | 'hint' | 'party' | 'love-letter' | 'mailbox',
  staticVisuals?: boolean,
  testId?: string
}>(), {staticVisuals: false});

const host = ref<HTMLDivElement>();
let player: {remove: () => void, loadPromise: Promise<unknown>} | undefined;
let disposed = false;

const emoji: Record<typeof props.kind, string> = {
  lock: '🔐',
  hint: '💡',
  party: '🥳',
  'love-letter': '💌',
  mailbox: '📬'
};

function removePlayer(nextPlayer: typeof player) {
  if(!nextPlayer) return;
  void nextPlayer.loadPromise.then(() => nextPlayer.remove()).catch(() => {});
}

onMounted(() => {
  if(!host.value) return;
  host.value.classList.add('media-sticker-wrapper');
  if(props.staticVisuals) {
    host.value.textContent = emoji[props.kind];
    return;
  }

  if(props.kind === 'lock' || props.kind === 'hint' || props.kind === 'party') {
    void wrapStickerEmoji({
      div: host.value,
      width: props.kind === 'lock' ? 168 : 160,
      height: props.kind === 'lock' ? 168 : 160,
      emoji: emoji[props.kind]
    }).catch(() => {
      if(!disposed && host.value) host.value.textContent = emoji[props.kind];
    });
    return;
  }

  const name: LottieAssetName = props.kind === 'love-letter' ? 'LoveLetter' : 'Mailbox';
  void lottieLoader.loadAnimationAsAsset({
    container: host.value,
    width: 160,
    height: 160,
    loop: false,
    autoplay: true,
    group: 'none'
  }, name).then((nextPlayer) => {
    if(disposed) {
      removePlayer(nextPlayer);
      return;
    }
    player = nextPlayer;
  }).catch(() => {
    if(!disposed && host.value) host.value.textContent = emoji[props.kind];
  });
});

onBeforeUnmount(() => {
  disposed = true;
  removePlayer(player);
  player = undefined;
});
</script>

<template lang="pug">
div(:data-testid="props.testId" ref="host")
</template>
