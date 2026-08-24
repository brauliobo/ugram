<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue';
import type {Middleware, MiddlewareHelper} from '@helpers/middleware';
import {avatarNew} from '@components/avatarNew';

const props = defineProps<{
  peerId: PeerId,
  size: number,
  middleware: Middleware
}>();

const host = ref<HTMLDivElement>();
let middlewareHelper: MiddlewareHelper | undefined;

onMounted(() => {
  if(!host.value) return;

  middlewareHelper = props.middleware.create();
  const avatar = avatarNew({
    middleware: middlewareHelper.get(),
    peerId: props.peerId,
    size: props.size
  });
  host.value.append(avatar.node);
});

onBeforeUnmount(() => {
  middlewareHelper?.destroy();
  middlewareHelper = undefined;
});
</script>

<template lang="pug">
div.session-avatar(ref="host")
</template>
