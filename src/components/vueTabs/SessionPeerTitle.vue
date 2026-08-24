<script setup>import { onBeforeUnmount, onMounted, ref } from 'vue';
import PeerTitle from '@components/peerTitle';
const props = defineProps({
    peerId: { type: Number, required: true },
    username: { type: Boolean, required: false }
});
const host = ref();
let peerTitle;
onMounted(() => {
    if (!host.value)
        return;
    peerTitle = new PeerTitle();
    host.value.append(peerTitle.element);
    void peerTitle.update({
        peerId: props.peerId,
        username: props.username
    });
});
onBeforeUnmount(() => {
    peerTitle === null || peerTitle === void 0 ? void 0 : peerTitle.element.remove();
    peerTitle = undefined;
});</script>

<template lang="pug">
span.session-peer-title(ref="host")
</template>
