<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {getIconContent} from '@components/icon';
import rootScope from '@lib/rootScope';

const props = defineProps({
  instance: {type: Object, required: true},
  managers: {type: Object, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const messages = ref([]);
const draft = ref('');
const sending = ref(false);
const canManage = ref(false);
const error = ref('');
const isEncrypted = computed(() => !!props.instance.e2e);
const canSend = computed(() => !isEncrypted.value || typeof props.instance.sendGroupCallMessage === 'function');

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

function isCurrent(groupCallId) {
  return String(groupCallId) === String(props.instance.id);
}

function onMessage(event) {
  if(!isCurrent(event.groupCallId)) return;
  const next = messages.value.filter((message) => String(message.id) !== String(event.message.id));
  next.push(event.message);
  messages.value = next.sort((a, b) => (a.date || 0) - (b.date || 0) || (a.id || 0) - (b.id || 0));
}

function onDeleted(event) {
  if(!isCurrent(event.groupCallId)) return;
  const deleted = new Set((event.messageIds || []).map((id) => String(id)));
  messages.value = messages.value.filter((message) => !deleted.has(String(message.id)));
}

async function load() {
  const manager = props.managers.appGroupCallsManager;
  if(!manager?.getCachedGroupCallMessages) return;
  messages.value = await manager.getCachedGroupCallMessages(props.instance.id);
}

async function loadPermissions() {
  const manager = props.managers.appChatsManager;
  if(!manager?.hasRights || props.instance.chatId === undefined) return;
  try {
    canManage.value = !!await manager.hasRights(props.instance.chatId, 'manage_call');
  }
  catch(err) {
    canManage.value = false;
  }
}

async function send() {
  const text = draft.value.trim();
  if(!text || sending.value || !canSend.value) return;
  sending.value = true;
  error.value = '';
  try {
    if(isEncrypted.value) await props.instance.sendGroupCallMessage(text);
    else await props.managers.appGroupCallsManager.sendGroupCallMessage(props.instance.id, {message: text});
    draft.value = '';
  }
  catch(err) {
    error.value = err?.message || 'Unable to send message';
  }
  finally {
    sending.value = false;
  }
}

async function deleteMessage(message) {
  const fromId = message.from_id && getPeerId(message.from_id);
  const selfId = props.managers.appPeersManager?.peerId;
  if(!canManage.value && String(fromId) !== String(selfId)) return;
  error.value = '';
  try {
    await props.managers.appGroupCallsManager.deleteGroupCallMessages(props.instance.id, [message.id]);
  }
  catch(err) {
    error.value = err?.message || 'Unable to delete message';
  }
}
async function deleteParticipantMessages(message) {
  if(!canManage.value || isEncrypted.value || !message.from_id) return;
  error.value = '';
  try {
    const {default: confirmationPopup} = await import('@components/confirmationPopup');
    await confirmationPopup({
      titleLangKey: 'VoiceChat.Chat.DeleteAll',
      descriptionLangKey: 'VoiceChat.Chat.DeleteAllConfirm',
      button: {langKey: 'Delete', isDanger: true}
    });
    await props.managers.appGroupCallsManager.deleteGroupCallParticipantMessages(props.instance.id, getPeerId(message.from_id));
  }
  catch(err) {
    if(!err) return;
    error.value = err?.message || 'Unable to delete participant messages';
  }
}

onMounted(() => {
  i18n.subscribe(() => languageVersion.value++, lifecycle);
  rootScope.addEventListener('group_call_message', onMessage);
  rootScope.addEventListener('group_call_messages_deleted', onDeleted);
  void load();
  void loadPermissions();
});

onBeforeUnmount(() => {
  rootScope.removeEventListener('group_call_message', onMessage);
  rootScope.removeEventListener('group_call_messages_deleted', onDeleted);
  lifecycle.dispose();
});
</script>

<template lang="pug">
section.group-call-chat(aria-label="Group call chat")
  header.group-call-chat__header
    strong {{ t('VoiceChat.Chat.Title') }}
    span(v-if="isEncrypted && canSend") {{ t('VoiceChat.Chat.Encrypted') }}
    span(v-else-if="isEncrypted") {{ t('VoiceChat.Chat.EncryptedUnavailable') }}
  .group-call-chat__messages(role="log" aria-live="polite" aria-relevant="additions removals")
    p.group-call-chat__empty(v-if="!messages.length && !isEncrypted") {{ t('VoiceChat.Chat.Empty') }}
    p.group-call-chat__empty(v-else-if="!messages.length && canSend") {{ t('VoiceChat.Chat.Empty') }}
    p.group-call-chat__empty(v-else-if="!messages.length") {{ t('VoiceChat.Chat.EncryptedUnavailable') }}
    article.group-call-chat__message(v-for="message in messages" :key="message.id")
      .group-call-chat__message-copy
        strong {{ message.from_id ? String(getPeerId(message.from_id)) : 'Participant' }}
        span {{ typeof message.message === 'string' ? message.message : (message.message?.text || '') }}
      button.btn-icon.group-call-chat__delete(v-if="!isEncrypted" type="button" :aria-label="t('VoiceChat.Chat.Delete')" @click="deleteMessage(message)")
        span.tgico(aria-hidden="true") {{ getIconContent('delete') }}
      button.btn-icon.group-call-chat__delete-all(v-if="canManage && !isEncrypted && message.from_id" type="button" :aria-label="t('VoiceChat.Chat.DeleteAll')" @click="deleteParticipantMessages(message)")
        span.tgico(aria-hidden="true") {{ getIconContent('delete') }}
  p.group-call-chat__error(v-if="error" role="alert") {{ error }}
  form.group-call-chat__composer(@submit.prevent="send")
    input(type="text" v-model="draft" :disabled="sending || !canSend" :placeholder="t('VoiceChat.Chat.Placeholder')" :aria-label="t('VoiceChat.Chat.Placeholder')")
    button.btn-icon(type="submit" :disabled="sending || !canSend || !draft.trim()" :aria-label="t('VoiceChat.Chat.Send')")
      span.tgico(aria-hidden="true") {{ getIconContent('send') }}
</template>

<style scoped>
.group-call-chat { display: flex; min-height: 11rem; flex-direction: column; border-top: 1px solid rgba(255,255,255,.08); }
.group-call-chat__header { display: flex; align-items: center; justify-content: space-between; gap: .5rem; padding: .625rem .5rem; }
.group-call-chat__header span { color: var(--secondary-text-color); font-size: .75rem; text-align: right; }
.group-call-chat__messages { display: flex; min-height: 0; flex: 1; flex-direction: column; gap: .375rem; overflow: auto; padding: 0 .5rem .5rem; }
.group-call-chat__empty { margin: auto; color: var(--secondary-text-color); font-size: .8125rem; text-align: center; }
.group-call-chat__message { display: flex; align-items: flex-start; gap: .25rem; padding: .375rem .5rem; border-radius: .5rem; background: rgba(255,255,255,.08); }
.group-call-chat__message-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: .125rem; }
.group-call-chat__message-copy strong { color: var(--secondary-text-color); font-size: .6875rem; }
.group-call-chat__message-copy span { overflow-wrap: anywhere; font-size: .8125rem; }
.group-call-chat__delete { flex: 0 0 auto; color: var(--secondary-text-color); }
.group-call-chat__error { margin: 0; padding: 0 .5rem .25rem; color: var(--danger-color); font-size: .75rem; }
.group-call-chat__composer { display: flex; gap: .375rem; padding: .5rem; }
.group-call-chat__composer input { min-width: 0; flex: 1; padding: .5rem .625rem; border: 1px solid rgba(255,255,255,.16); border-radius: 1rem; background: rgba(0,0,0,.2); color: inherit; }
.group-call-chat__composer button { color: var(--primary-color); }
</style>
