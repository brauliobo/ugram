<script setup>
import {computed, onBeforeUnmount, ref, shallowRef} from 'vue';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import shake from '@helpers/dom/shake';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import CheckCircle from '@/vue/common/display/CheckCircle.vue';
import Row from '@/vue/common/layout/Row.vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import backend from '@backend';

const props = defineProps({
  middleware: {type: [Function, Object], required: true},
  row: {type: Object, required: true}
});
const emit = defineEmits(['toggle']);
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const root = shallowRef();

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const subtitle = computed(() => {
  const {canSelect, participantsCount, peer} = props.row;
  if(backend.model.peer.isUser(peer)) return t(backend.model.peer.isBot(peer) ? 'SharedFolder.Cant.ShareBots' : 'SharedFolder.Cant.ShareUsers');
  if(!canSelect) return t('SharedFolder.Cant.Share');
  return t(backend.model.peer.hasBroadcastFlag(peer) ? 'Peer.Status.Subscribers' : 'Peer.Status.Member', [numberThousandSplitter(participantsCount)]);
});

let rejectTimer;

function reject() {
  if(!root.value) return;
  if(rejectTimer !== undefined) window.clearTimeout(rejectTimer);
  root.value.classList.add('is-rejected');
  shake(root.value);
  rejectTimer = window.setTimeout(() => {
    rejectTimer = undefined;
    root.value?.classList.remove('is-rejected');
  }, 500);
}

defineExpose({reject});
i18n.subscribe(() => languageVersion.value++, lifecycle);
onBeforeUnmount(() => {
  if(rejectTimer !== undefined) {
    window.clearTimeout(rejectTimer);
    rejectTimer = undefined;
  }
  lifecycle.dispose();
});
</script>

<template lang="pug">
.shared-folder-peer-wrap(ref="root" :class="{'cant-select': !row.canSelect, 'is-selected': row.selected}")
  Row.shared-folder-peer(
    clickable
    single-line
    role="checkbox"
    :selected="row.selected"
    :aria-checked="row.selected"
    :aria-disabled="!row.canSelect"
    :aria-describedby="`shared-folder-peer-status-${row.peerId}`"
    :test-id="`shared-peer-${row.peerId}`"
    @click="emit('toggle', row)"
  )
    template(#leading="")
      SessionAvatar(:peer-id="row.peerId" :size="42" :middleware="middleware")
    .shared-folder-peer-title
      SessionPeerTitle(:peer-id="row.peerId")
    .shared-folder-peer-subtitle(:id="`shared-folder-peer-status-${row.peerId}`") {{ subtitle }}
    template(#trailing="")
      CheckCircle(:checked="row.selected" :disabled="!row.canSelect")
</template>

<style scoped>
.shared-folder-peer-wrap {
  border-radius: var(--ds-radius-md);
}

.shared-folder-peer {
  min-height: var(--ds-space-16);
}

.cant-select .shared-folder-peer {
  color: var(--secondary-text-color);
}

.shared-folder-peer-title {
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-snug);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shared-folder-peer-subtitle {
  color: var(--secondary-text-color);
  font-size: var(--type-secondary-size);
  line-height: var(--type-secondary-leading);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.is-rejected {
  outline: var(--ds-border-width-medium) solid var(--danger-color);
  outline-offset: calc(var(--ds-space-0-5) * -1);
}
</style>
