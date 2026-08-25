<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, subscribeToRootScopeEvent} from '@/vue/adapters';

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
    managers: props.controller.managers,
    peerId: props.peerId,
    plainText: true,
    useManagers: true
  });
  if(!lifecycle.disposed) title.value = nextTitle;
}

onMounted(() => {
  subscribeToRootScopeEvent('peer_title_edit', ({peerId}) => {
    if(peerId === props.peerId) void refreshTitle();
  }, lifecycle);
  void refreshTitle();
});

onBeforeUnmount(() => lifecycle.dispose());

async function open() {
  const {default: appImManager} = await import('@lib/appImManager');
  appImManager.setInnerPeer({peerId: props.peerId});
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
