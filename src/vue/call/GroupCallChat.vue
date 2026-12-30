<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsStateBlock from '@/vue/common/DsStateBlock.vue';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import mergeEntities from '@lib/richTextProcessor/mergeEntities';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import parseMarkdown from '@lib/richTextProcessor/parseMarkdown';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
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
const peerTitles = ref(new Map());
const stars = ref();
const showStars = ref(false);
const starsAmount = ref('');
const isEncrypted = computed(() => !!props.instance.e2e);
const canSend = computed(() => !isEncrypted.value || typeof props.instance.sendGroupCallMessage === 'function');
const canSendStars = computed(() => !isEncrypted.value && !!stars.value);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function isCurrent(groupCallId) {
  return String(groupCallId) === String(props.instance.id);
}

function getMessageText(message) {
  if(typeof message.message === 'string') return {text: message.message, entities: []};
  return message.message || {text: '', entities: []};
}

const renderedMessageSignatures = new WeakMap();

function getMessageSignature(textObj) {
  const entities = textObj.entities || [];
  if(!entities.length) return textObj.text;
  return `${textObj.text}\0${JSON.stringify(entities, (_key, value) => typeof value === 'bigint' ? String(value) : value)}`;
}

function renderMessage(target, message) {
  if(!target) return;
  const text = getMessageText(message);
  const signature = getMessageSignature(text);
  if(renderedMessageSignatures.get(target) === signature) return;
  renderedMessageSignatures.set(target, signature);
  target.replaceChildren(wrapRichText(text.text, {
    entities: text.entities || [],
    textColor: 'primary-text-color'
  }));
}

function senderTitle(message) {
  const id = message.from_id && getPeerId(message.from_id);
  if(!id) return t('VoiceChat.Status.You');
  return peerTitles.value.get(String(id)) || String(id);
}

async function loadPeerTitle(peerId) {
  if(!peerId || peerTitles.value.has(String(peerId))) return;
  try {
    const title = await getPeerTitle({
      managers: props.managers,
      peerId,
      plainText: true,
      useManagers: true
    });
    const next = new Map(peerTitles.value);
    next.set(String(peerId), title || String(peerId));
    peerTitles.value = next;
  }
  catch(error) {
    void error;
  }
}

function loadMessagePeerTitle(message) {
  const fromId = message.from_id && getPeerId(message.from_id);
  if(fromId) void loadPeerTitle(fromId);
}

function onMessage(event) {
  if(!isCurrent(event.groupCallId)) return;
  const next = messages.value.filter((message) => String(message.id) !== String(event.message.id));
  next.push(event.message);
  messages.value = next.sort((a, b) => (a.date || 0) - (b.date || 0) || (a.id || 0) - (b.id || 0));
  loadMessagePeerTitle(event.message);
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
  messages.value.forEach(loadMessagePeerTitle);
}

async function loadPermissions() {
  const manager = props.managers.appChatsManager;
  if(!manager?.hasRights || props.instance.chatId === undefined) return;
  try {
    canManage.value = !!await manager.hasRights(props.instance.chatId, 'manage_call');
  }
  catch(error) {
    canManage.value = false;
  }
}

async function loadStars() {
  if(isEncrypted.value) return;
  try {
    stars.value = await props.managers.appGroupCallsManager.getGroupCallStars(props.instance.id);
    donorEntries().forEach((donor) => {
      if(donor.peerId) void loadPeerTitle(donor.peerId);
    });
  }
  catch(error) {
    void error;
  }
}

function starsTotal() {
  return Number(stars.value?.total_stars || stars.value?.total || 0);
}

function donorEntries() {
  return (stars.value?.top_donors || stars.value?.topDonors || []).slice(0, 5).map((donor, index) => ({
    key: `${donor.peer_id || donor.peer || 'anonymous'}-${index}`,
    peerId: donor.peer_id ? getPeerId(donor.peer_id) : donor.peer ? getPeerId(donor.peer) : undefined,
    amount: Number(donor.stars || donor.amount || 0)
  }));
}

async function send() {
  const text = draft.value.trim();
  if(!text || sending.value || !canSend.value) return;
  sending.value = true;
  error.value = '';
  try {
    const [message, markdownEntities] = parseMarkdown(text, [], false);
    const entities = mergeEntities(markdownEntities, parseEntities(message));
    const amount = canSendStars.value ? Math.max(0, Number(starsAmount.value) || 0) : 0;
    const textWithEntities = {_: 'textWithEntities', text: message, entities};
    if(isEncrypted.value) await props.instance.sendGroupCallMessage(textWithEntities);
    else await props.managers.appGroupCallsManager.sendGroupCallMessage(props.instance.id, {
      allowPaidStars: amount || undefined,
      message: textWithEntities
    });
    draft.value = '';
    starsAmount.value = '';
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
  void loadStars();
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
    button.group-call-chat__stars-toggle(v-else type="button" :aria-expanded="showStars" @click="showStars = !showStars")
      DsIcon(name="star")
      span {{ starsTotal() }}
  .group-call-chat__stars(v-if="showStars && !isEncrypted" data-testid="group-call-stars")
    strong {{ t('VoiceChat.Stars.Title') }}
    span {{ t('VoiceChat.Stars.Total', [starsTotal()]) }}
    ul(v-if="donorEntries().length")
      li(v-for="donor in donorEntries()" :key="donor.key")
        span {{ donor.peerId ? (peerTitles.get(String(donor.peerId)) || donor.peerId) : t('VoiceChat.Stars.Anonymous') }}
        strong {{ donor.amount }} ★
    p(v-else) {{ t('VoiceChat.Stars.Empty') }}
  .group-call-chat__messages(role="log" aria-live="polite" aria-relevant="additions removals")
    DsStateBlock.group-call-chat__empty(
      v-if="!messages.length"
      kind="empty"
      compact
      :message="t(!isEncrypted || canSend ? 'VoiceChat.Chat.Empty' : 'VoiceChat.Chat.EncryptedUnavailable')"
    )
    article.group-call-chat__message(v-for="message in messages" :key="message.id")
      .group-call-chat__message-copy
        strong {{ senderTitle(message) }}
        div.group-call-chat__rich-text(dir="auto" :ref="(element) => renderMessage(element, message)")
      button.btn-icon.group-call-chat__delete(v-if="!isEncrypted" type="button" :aria-label="t('VoiceChat.Chat.Delete')" @click="deleteMessage(message)")
        DsIcon(name="delete")
      button.btn-icon.group-call-chat__delete-all(v-if="canManage && !isEncrypted && message.from_id" type="button" :aria-label="t('VoiceChat.Chat.DeleteAll')" @click="deleteParticipantMessages(message)")
        DsIcon(name="delete")
  p.group-call-chat__error(v-if="error" role="alert") {{ error }}
  form.group-call-chat__composer(@submit.prevent="send")
    input(type="text" v-model="draft" :disabled="sending || !canSend" :placeholder="t('VoiceChat.Chat.Placeholder')" :aria-label="t('VoiceChat.Chat.Placeholder')")
    input.group-call-chat__stars-input(v-if="canSendStars" type="number" min="0" step="1" inputmode="numeric" v-model="starsAmount" :disabled="sending" :placeholder="t('VoiceChat.Stars.Amount')" :aria-label="t('VoiceChat.Stars.Amount')")
    button.btn-icon(type="submit" :disabled="sending || !canSend || !draft.trim()" :aria-label="t('VoiceChat.Chat.Send')")
      DsIcon(name="send")
</template>

<style scoped>
.group-call-chat { display: flex; min-height: var(--ds-size-180); flex-direction: column; border-top: var(--ds-border-width-hairline) solid var(--ds-white-08); }
.group-call-chat__header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-2); padding: var(--ds-space-2-5) var(--ds-space-2); }
.group-call-chat__header span { color: var(--secondary-text-color); font-size: var(--ds-text-xs); text-align: right; }
.group-call-chat__stars-toggle { display: inline-flex; align-items: center; gap: var(--ds-space-1); border: 0; background: transparent; color: var(--primary-color); }
.group-call-chat__stars { display: flex; flex-direction: column; gap: var(--ds-space-1); padding: var(--ds-space-1-5) var(--ds-space-2) var(--ds-space-2); border-radius: var(--ds-radius-md); background: var(--ds-white-06); font-size: var(--ds-text-xs); }
.group-call-chat__stars ul { display: flex; flex-direction: column; gap: var(--ds-space-0-5); margin: 0; padding: 0; list-style: none; }
.group-call-chat__stars li { display: flex; justify-content: space-between; color: var(--secondary-text-color); }
.group-call-chat__stars li strong { color: var(--primary-color); }
.group-call-chat__messages { display: flex; min-height: 0; flex: 1; flex-direction: column; gap: var(--ds-space-1-5); overflow: auto; padding: 0 var(--ds-space-2) var(--ds-space-2); }
.group-call-chat__empty { margin: auto; }
.group-call-chat__message { display: flex; align-items: flex-start; gap: var(--ds-space-1); padding: var(--ds-space-1-5) var(--ds-space-2); border-radius: var(--ds-radius-md); background: var(--ds-white-08); }
.group-call-chat__message-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: var(--ds-space-0-5); }
.group-call-chat__message-copy strong { color: var(--secondary-text-color); font-size: var(--ds-text-xs); }
.group-call-chat__rich-text { overflow-wrap: anywhere; font-size: var(--ds-text-base); }
.group-call-chat__delete { flex: 0 0 auto; color: var(--secondary-text-color); }
.group-call-chat__delete-all { flex: 0 0 auto; color: var(--secondary-text-color); }
.group-call-chat__error { margin: 0; padding: 0 var(--ds-space-2) var(--ds-space-1); color: var(--danger-color); font-size: var(--ds-text-xs); }
.group-call-chat__composer { display: flex; gap: var(--ds-space-1-5); padding: var(--ds-space-2); }
.group-call-chat__composer input { min-width: 0; flex: 1; padding: var(--ds-space-2) var(--ds-space-2-5); border: var(--ds-border-width-hairline) solid var(--ds-white-16); border-radius: var(--ds-radius-xl); background: var(--ds-black-20); color: inherit; }
.group-call-chat__composer .group-call-chat__stars-input { max-width: var(--ds-space-16); flex: 0 0 var(--ds-space-16); }
.group-call-chat__composer button { color: var(--primary-color); }
</style>
