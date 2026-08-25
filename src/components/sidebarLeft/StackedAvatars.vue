<script setup vapor>
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import StackedAvatars from '@components/stackedAvatars';
import {getMiddleware} from '@helpers/middleware';

const props = defineProps({
  avatarSize: {type: Number, required: true},
  lazyLoadQueue: Object,
  peerIds: {type: Array, default: () => []}
});
const host = ref();
const middleware = getMiddleware();
let renderer;

function mountRenderer() {
  renderer = new StackedAvatars({
    avatarSize: props.avatarSize,
    lazyLoadQueue: props.lazyLoadQueue,
    middleware: middleware.get()
  });
  host.value.replaceChildren(renderer.container);
  void renderer.render(props.peerIds);
}

onMounted(mountRenderer);
watch(() => props.peerIds, (peerIds) => {
  if(renderer) void renderer.render(peerIds);
}, {deep: true});
watch(() => props.avatarSize, () => {
  middleware.clean();
  host.value.replaceChildren();
  mountRenderer();
});
onBeforeUnmount(() => middleware.destroy());
</script>

<template lang="pug">
span.stacked-avatars-host(ref="host" aria-hidden="true")
</template>

<style scoped>
.stacked-avatars-host {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
</style>
