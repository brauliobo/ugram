<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import lottieLoader from '@lib/lottie/lottieLoader';

const props = defineProps({
  name: {type: String, required: true},
  size: {type: Number, required: false, default: 100}
});
const host = ref();
let player;
let disposed = false;

function removePlayerWhenReady(nextPlayer) {
  void nextPlayer.loadPromise.then(() => {
    if(!nextPlayer.destroyed) nextPlayer.remove();
  }).catch(() => {});
}

onMounted(() => {
  if(!host.value) return;
  void lottieLoader.loadAnimationAsAsset({
    container: host.value,
    loop: false,
    autoplay: true,
    width: props.size,
    height: props.size,
    group: 'none'
  }, props.name).then((nextPlayer) => {
    if(disposed) {
      removePlayerWhenReady(nextPlayer);
      return;
    }
    player = nextPlayer;
  }).catch(() => {});
});

onBeforeUnmount(() => {
  disposed = true;
  if(player) removePlayerWhenReady(player);
});
</script>

<template lang="pug">
.passcode-lottie-container(
  :style="{width: props.size + 'px', height: props.size + 'px'}"
  ref="host"
  @click="player?.playOrRestart()"
)
</template>

<style scoped>
.passcode-lottie-container {
  position: relative;
  aspect-ratio: 1 / 1;
  max-width: var(--size, 100%);
  margin: var(--ds-space-4) auto 0;
  cursor: pointer;
}
</style>
