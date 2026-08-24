<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue';
import PeerTitle from '@components/peerTitle';

const props = defineProps<{
  peerId: PeerId,
  username?: boolean
}>();

const host = ref<HTMLSpanElement>();
let peerTitle: PeerTitle | undefined;

onMounted(() => {
  if(!host.value) return;

  peerTitle = new PeerTitle();
  host.value.append(peerTitle.element);
  void peerTitle.update({
    peerId: props.peerId,
    username: props.username
  });
});

onBeforeUnmount(() => {
  peerTitle?.element.remove();
  peerTitle = undefined;
});
</script>

<template lang="pug">
span.session-peer-title(ref="host")
</template>
