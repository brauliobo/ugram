<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue';
import type {LottieAssetName} from '@lib/lottie/lottieLoader';
import type LottiePlayer from '@lib/lottie/lottiePlayer';
import lottieLoader from '@lib/lottie/lottieLoader';
import styles from '@components/settingsTabLottieAnimation.module.scss';

const props = withDefaults(defineProps<{name: LottieAssetName, size?: number}>(), {size: 100});
const host = ref<HTMLDivElement>();
let player: LottiePlayer | undefined;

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
    player = nextPlayer;
  });
});

onBeforeUnmount(() => player?.remove());
</script>

<template lang="pug">
div(:class="styles.Container" :style="{width: props.size + 'px', height: props.size + 'px'}" ref="host" @click="player?.playOrRestart()")
</template>
