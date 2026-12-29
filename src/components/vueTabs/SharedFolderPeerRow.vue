<script setup vapor>
import {computed, onBeforeUnmount, ref, shallowRef} from 'vue';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import shake from '@helpers/dom/shake';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';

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
  if(peer?._ === 'user') return t(peer.pFlags?.bot ? 'SharedFolder.Cant.ShareBots' : 'SharedFolder.Cant.ShareUsers');
  if(!canSelect) return t('SharedFolder.Cant.Share');
  return t(peer.pFlags?.broadcast ? 'Peer.Status.Subscribers' : 'Peer.Status.Member', [numberThousandSplitter(participantsCount)]);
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
button.shared-folder-peer.row.row-with-padding.hover-effect(
  ref="root"
  type="button"
  role="checkbox"
  :class="{'cant-select': !row.canSelect, 'is-selected': row.selected}"
  :aria-checked="row.selected"
  :aria-disabled="!row.canSelect"
  :aria-describedby="`shared-folder-peer-status-${row.peerId}`"
  :data-testid="`shared-peer-${row.peerId}`"
  @click="emit('toggle', row)"
)
  .row-media.row-media-abitbigger
    SessionAvatar(:peer-id="row.peerId" :size="42" :middleware="middleware")
  .row-row
    .row-title
      SessionPeerTitle(:peer-id="row.peerId")
    .row-subtitle(:id="`shared-folder-peer-status-${row.peerId}`") {{ subtitle }}
  span.shared-folder-peer-checkbox(aria-hidden="true")
    span.tgico.tgico-check(v-if="row.selected") {{ getIconContent('check') }}
</template>

<style scoped>
.shared-folder-peer {
  align-items: center;
  background: transparent;
  border: 0;
  color: var(--primary-text-color);
  cursor: pointer;
  display: flex;
  min-height: var(--ds-space-16);
  text-align: start;
  width: 100%;
}

.shared-folder-peer.cant-select {
  color: var(--secondary-text-color);
}

.shared-folder-peer-checkbox {
  align-items: center;
  border: var(--ds-border-secondary);
  border-radius: var(--ds-radius-round);
  display: flex;
  flex: 0 0 var(--ds-space-5-5);
  height: var(--ds-space-5-5);
  justify-content: center;
  margin-inline-start: var(--ds-space-3);
  width: var(--ds-space-5-5);
}

.is-selected .shared-folder-peer-checkbox {
  background: var(--primary-color);
  border-color: var(--primary-color);
  color: var(--ds-color-white);
}

.shared-folder-peer-checkbox .tgico {
  font-size: var(--ds-text-md);
}

.is-rejected {
  outline: var(--ds-border-width-medium) solid var(--danger-color);
  outline-offset: calc(var(--ds-space-0-5) * -1);
}
</style>
