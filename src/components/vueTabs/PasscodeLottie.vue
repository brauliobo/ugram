<script setup>import { onBeforeUnmount, onMounted, ref } from 'vue';
import lottieLoader from '@lib/lottie/lottieLoader';
import styles from '@components/settingsTabLottieAnimation.module.scss';
const props = defineProps({
    name: { type: String, required: true },
    size: { type: Number, required: false, default: 100 }
});
const host = ref();
let player;
let disposed = false;
function removePlayerWhenReady(nextPlayer) {
    void nextPlayer.loadPromise.then(() => {
        if (!nextPlayer.destroyed)
            nextPlayer.remove();
    }).catch(() => { });
}
onMounted(() => {
    if (!host.value)
        return;
    void lottieLoader.loadAnimationAsAsset({
        container: host.value,
        loop: false,
        autoplay: true,
        width: props.size,
        height: props.size,
        group: 'none'
    }, props.name).then((nextPlayer) => {
        if (disposed) {
            removePlayerWhenReady(nextPlayer);
            return;
        }
        player = nextPlayer;
    }).catch(() => { });
});
onBeforeUnmount(() => {
    disposed = true;
    if (player)
        removePlayerWhenReady(player);
});</script>

<template lang="pug">
div(:class="styles.Container" :style="{width: props.size + 'px', height: props.size + 'px'}" ref="host" @click="player?.playOrRestart()")
</template>
