<script setup>
import {computed, onBeforeUnmount, ref, shallowRef} from 'vue';
import backend, {BACKEND_EVENTS} from '@backend';
import {ChatRight} from '@backend/model';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import {showPickUser2Popup} from '@components/popups/pickUser';
import {readHistory} from '@components/popups/importHistory/files';
import {normalizeFileMimeType} from '@helpers/files/getFileMimeType';
import {getPeerDisplayName} from '@helpers/peerDisplayName';

const {t} = createI18nAdapter();
const source = shallowRef();
const media = shallowRef([]);
const target = shallowRef();
const phase = ref('choose');
const errorKey = ref('');
const progress = ref(0);
const busy = computed(() => phase.value === 'checking' || phase.value === 'uploading');
const taskId = crypto.randomUUID();
const off = backend.events.on(BACKEND_EVENTS.HISTORY_IMPORT_PROGRESS, (update) => {
  if(update.taskId === taskId) progress.value = Math.floor(update.done * 100 / update.total);
});

onBeforeUnmount(() => {
  off();
  if(phase.value === 'uploading') void backend.history.cancelImport(taskId);
});

async function chooseFile(event) {
  const file = event.target.files[0];
  if(!file) return;
  media.value = [];
  errorKey.value = '';
  target.value = source.value = undefined;
  phase.value = 'checking';
  try {
    source.value = await readHistory(file);
    media.value = source.value.attachments;
  } catch{
    event.target.value = '';
    errorKey.value = 'ImportHistoryInvalid';
  } finally {
    phase.value = 'choose';
  }
}

function eligible(peer) {
  const {direct, group} = source.value.parsed;
  const model = backend.model.peer;
  if(model.isUser(peer)) return !group && model.isRegularUser(peer) && model.isMutualContact(peer);
  return !direct && model.isAnyGroup(peer) && (model.isCreator(peer) || model.hasAdminRight(peer, ChatRight.CHANGE_INFO));
}

async function selectChat() {
  const peerId = await showPickUser2Popup({
    peerType: ['dialogs', 'contacts'],
    filterPeerTypeBy: eligible,
    chatRightsActions: [ChatRight.SEND_TEXT],
    titleLangKey: 'SelectChat',
    exceptSelf: true,
    multiSelect: false
  }).catch((error) => {
    if(error !== undefined) throw error;
  });
  if(!peerId) return;
  errorKey.value = '';
  target.value = undefined;
  phase.value = 'checking';
  try {
    const confirmation = await backend.history.checkDestination(peerId);
    const peer = backend.peers.peek(peerId);
    target.value = {peerId, confirmation, name: getPeerDisplayName(peer), upgrade: backend.model.peer.isChat(peer)};
  } catch{
    errorKey.value = 'ImportHistoryDenied';
  } finally {
    phase.value = 'choose';
  }
}

async function start() {
  phase.value = 'uploading';
  progress.value = 0;
  errorKey.value = '';
  try {
    const ok = await backend.history.importChat({
      taskId,
      peerId: target.value.peerId,
      transcript: source.value.transcript,
      attachments: media.value.map(normalizeFileMimeType)
    });
    if(!ok) throw new Error('Import rejected');
    phase.value = 'done';
    source.value = target.value = undefined;
    media.value = [];
  } catch{
    phase.value = 'choose';
    errorKey.value = 'ImportHistoryFailed';
  }
}
</script>

<template lang="pug">
Stack.history-import(gap="md")
  StateBlock(v-if="phase === 'done'" kind="empty" :message="t('ImportHistoryDone')" test-id="import-done")
  template(v-else="")
    p {{ t('ImportHistoryHint') }}
    label
      span {{ t('ImportHistoryFile') }}
      input(type="file" accept=".zip,.txt" :disabled="busy" data-testid="history-file" @change="chooseFile")
    template(v-if="source")
      strong(v-if="source.parsed.title") {{ source.parsed.title }}
      label
        span {{ t('ImportHistoryMedia') }} ({{ media.length }})
        input(type="file" multiple :disabled="busy" data-testid="history-media" @change="media = source.attachments.concat(Array.from($event.target.files))")
      Button(variant="secondary" :disabled="busy" test-id="import-select" @click="selectChat") {{ t('SelectChat') }}
    StateBlock(v-if="phase === 'checking'" kind="loading" :message="t('Loading')")
    template(v-if="target")
      strong {{ t('ImportHistoryConfirm', [target.name]) }}
      p(v-if="target.upgrade") {{ t('ImportHistoryUpgrade') }}
      p {{ target.confirmation }}
      progress(v-if="busy" :value="progress" max="100" :aria-label="t('ImportHistory')") {{ progress }}%
      Button(v-else="" test-id="import-start" @click="start") {{ t('ImportHistory') }}
    StateBlock(v-if="errorKey" kind="error" :message="t(errorKey)" test-id="import-error")
</template>

<style scoped>
.history-import {
  max-width: min(24rem, 80vw);
  overflow-wrap: anywhere;
}
.history-import input,
.history-import progress {
  display: block;
  margin-block-start: var(--ds-space-2);
  width: 100%;
  accent-color: var(--primary-color);
}
.history-import input::file-selector-button {
  border: none;
  border-radius: var(--ds-space-2);
  padding: var(--ds-space-2) var(--ds-space-3);
  color: var(--primary-color);
  background: var(--light-primary-color);
  cursor: pointer;
}
</style>
