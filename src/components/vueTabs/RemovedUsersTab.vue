<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import type {ChannelParticipant} from '@layer';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {i18n} from '@lib/langPack';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import type {
  RemovedUsersPayload,
  RemovedUsersSnapshot,
  RemovedUsersSourceFactories,
  RemovedUsersTabBridge
} from '@components/vueTabs/removedUsersModel';
import {createRemovedUsersController} from '@components/vueTabs/removedUsersModel';

const props = defineProps<{
  tab: RemovedUsersTabBridge,
  payload: RemovedUsersPayload,
  sourceFactories?: RemovedUsersSourceFactories,
  onError?: (error: unknown) => void
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef<RemovedUsersSnapshot>({
  canChangePermissions: false,
  isLoading: true,
  isReady: false
});
const controller = createRemovedUsersController({
  tab: props.tab,
  payload: props.payload,
  sourceFactories: props.sourceFactories,
  getSubtitleForElement: async(peerId) => {
    const participant = snapshot.value.selector?.participants.get(peerId) as ChannelParticipant.channelParticipantBanned;
    if(!participant || participant._ !== 'channelParticipantBanned' || !participant.pFlags.left) return;

    return i18n('UserRemovedBy', [
      await wrapPeerTitle({peerId: participant.kicked_by.toPeerId(false)})
    ]);
  },
  onError: (error) => {
    props.onError?.(error);
    if(!props.onError) console.error('removed users error', error);
  }
});
snapshot.value = controller.getSnapshot();

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

function t(key: Parameters<typeof i18nAdapter.t>[0]) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const selectorTarget = computed(() => snapshot.value.selector?.scrollable.container);

onMounted(() => {
  const unsubscribe = controller.subscribe((nextSnapshot) => {
    snapshot.value = nextSnapshot;
  });
  lifecycle.onDispose(unsubscribe);
  void controller.start();
});

onBeforeUnmount(() => {
  controller.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.removed-users-tab(data-testid="removed-users-tab" :data-ready="snapshot.isReady")
  Teleport(:to="props.tab.content")
    button.btn-circle.btn-corner.z-depth-1.is-visible(
      v-if="snapshot.canChangePermissions"
      type="button"
      data-testid="removed-users-add"
      aria-label="Removed users"
      @click="controller.openAddParticipant()"
    )
      span.tgico.tgico-addmember_filled
  Teleport(v-if="selectorTarget" :to="selectorTarget")
    .sidebar-left-section-caption.sidebar-left-section-content(data-testid="removed-users-caption") {{ snapshot.caption ? t(snapshot.caption) : '' }}
</template>
