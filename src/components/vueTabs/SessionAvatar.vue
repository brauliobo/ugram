<script setup>import { onBeforeUnmount, onMounted, ref } from 'vue';
import { avatarNew } from '@components/avatarNew';
const props = defineProps({
    peerId: { type: Number, required: true },
    size: { type: Number, required: true },
    middleware: { type: [Function, Object], required: true }
});
const host = ref();
let middlewareHelper;
onMounted(() => {
    if (!host.value)
        return;
    middlewareHelper = props.middleware.create();
    const avatar = avatarNew({
        middleware: middlewareHelper.get(),
        peerId: props.peerId,
        size: props.size
    });
    host.value.append(avatar.node);
});
onBeforeUnmount(() => {
    middlewareHelper === null || middlewareHelper === void 0 ? void 0 : middlewareHelper.destroy();
    middlewareHelper = undefined;
});</script>

<template lang="pug">
div.session-avatar(ref="host")
</template>
