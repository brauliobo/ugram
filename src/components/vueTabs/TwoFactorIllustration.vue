<script setup>import { onBeforeUnmount, onMounted, ref } from 'vue';
import lottieLoader from '@lib/lottie/lottieLoader';
import wrapStickerEmoji from '@components/wrappers/stickerEmoji';
const props = defineProps({
    kind: { type: String, required: true },
    staticVisuals: { type: Boolean, required: false, default: false },
    testId: { type: String, required: false }
});
const host = ref();
let player;
let disposed = false;
const emoji = {
    lock: '🔐',
    hint: '💡',
    party: '🥳',
    'love-letter': '💌',
    mailbox: '📬'
};
function removePlayer(nextPlayer) {
    if (!nextPlayer)
        return;
    void nextPlayer.loadPromise.then(() => nextPlayer.remove()).catch(() => { });
}
onMounted(() => {
    if (!host.value)
        return;
    host.value.classList.add('media-sticker-wrapper');
    if (props.staticVisuals) {
        host.value.textContent = emoji[props.kind];
        return;
    }
    if (props.kind === 'lock' || props.kind === 'hint' || props.kind === 'party') {
        void wrapStickerEmoji({
            div: host.value,
            width: props.kind === 'lock' ? 168 : 160,
            height: props.kind === 'lock' ? 168 : 160,
            emoji: emoji[props.kind]
        }).catch(() => {
            if (!disposed && host.value)
                host.value.textContent = emoji[props.kind];
        });
        return;
    }
    const name = props.kind === 'love-letter' ? 'LoveLetter' : 'Mailbox';
    void lottieLoader.loadAnimationAsAsset({
        container: host.value,
        width: 160,
        height: 160,
        loop: false,
        autoplay: true,
        group: 'none'
    }, name).then((nextPlayer) => {
        if (disposed) {
            removePlayer(nextPlayer);
            return;
        }
        player = nextPlayer;
    }).catch(() => {
        if (!disposed && host.value)
            host.value.textContent = emoji[props.kind];
    });
});
onBeforeUnmount(() => {
    disposed = true;
    removePlayer(player);
    player = undefined;
});</script>

<template lang="pug">
div(:data-testid="props.testId" ref="host")
</template>
