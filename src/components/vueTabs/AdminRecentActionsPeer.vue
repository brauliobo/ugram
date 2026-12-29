<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';

const props = defineProps({
  avatar: {type: Boolean, default: false},
  middleware: {type: [Function, Object], required: false},
  peerId: {type: [String, Number], required: true},
  presentation: {type: Object, required: true},
  size: {type: Number, default: 32}
});

const revision = ref(0);
const peer = computed(() => {
  revision.value;
  return props.presentation.getPeer(props.peerId);
});
const initial = computed(() => [...peer.value.title][0]?.toLocaleUpperCase() || '?');
let unsubscribe;

onMounted(() => {
  unsubscribe = props.presentation.subscribePeer(props.peerId, () => revision.value++);
});

onBeforeUnmount(() => {
  unsubscribe?.();
  unsubscribe = undefined;
});
</script>

<template lang="pug">
span.admin-recent-actions-peer(:aria-label="peer.title" :title="peer.title")
  SessionAvatar(
    v-if="avatar && middleware"
    :middleware="middleware"
    :peer-id="Number(peerId)"
    :size="size"
  )
  span.admin-recent-actions-peer-initial(v-else-if="avatar" aria-hidden="true") {{ initial }}
  span.admin-recent-actions-peer-title {{ peer.title }}
</template>

<style scoped>
.admin-recent-actions-peer {
  display: inline-flex;
  min-width: 0;
  align-items: center;
  gap: var(--ds-space-2-5);
}

.admin-recent-actions-peer :deep(.session-avatar),
.admin-recent-actions-peer :deep(.avatar),
.admin-recent-actions-peer-initial {
  width: var(--admin-peer-avatar-size, var(--ds-space-8));
  height: var(--admin-peer-avatar-size, var(--ds-space-8));
  flex: 0 0 var(--admin-peer-avatar-size, var(--ds-space-8));
}

.admin-recent-actions-peer-initial {
  display: grid;
  place-items: center;
  border-radius: var(--ds-radius-round);
  background: var(--primary-color);
  color: var(--ds-color-white);
  font-size: var(--type-caption-size);
  font-weight: var(--type-weight-emphasis);
}

.admin-recent-actions-peer-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
