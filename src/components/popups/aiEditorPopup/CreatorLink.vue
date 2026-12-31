<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, subscribeToRootScopeEvent} from '@/vue/adapters';
import {openPeerProfile} from '@components/chat/userProfileRouting';
import backend, {BACKEND_EVENTS} from '@backend';

const props = defineProps({
  controller: {type: Object, required: true},
  peerId: {required: true}
});
const emit = defineEmits(['open']);
const lifecycle = createAdapterLifecycle();
const title = ref('');

async function refreshTitle() {
  const {default: getPeerTitle} = await import('@components/wrappers/getPeerTitle');
  const nextTitle = await getPeerTitle({
    peerId: props.peerId,
    plainText: true,
    useManagers: true
  });
  if(!lifecycle.disposed) title.value = nextTitle;
}

onMounted(() => {
  subscribeToRootScopeEvent(BACKEND_EVENTS.PEER_TITLE_EDIT, ({peerId}) => {
    if(peerId === props.peerId) void refreshTitle();
  }, lifecycle);
  void refreshTitle();
});

onBeforeUnmount(() => lifecycle.dispose());

async function open() {
  openPeerProfile(props.peerId);
  emit('open');
}
</script>

<template lang="pug">
button.ai-editor-creator-link(
  type="button"
  :aria-busy="!title"
  :disabled="!title"
  @click="open"
) {{ title }}
</template>
