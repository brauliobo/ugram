<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import Icon from '@/vue/common/display/Icon.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import mergeEntities from '@lib/richTextProcessor/mergeEntities';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import parseMarkdown from '@lib/richTextProcessor/parseMarkdown';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import backend, {BACKEND_EVENTS} from '@backend';
import {ChatRight} from '@backend/model';

const props = defineProps({
  instance: {type: Object, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const messages = ref([]);
const draft = ref('');
const sending = ref(false);
const canManage = ref(false);
const senders = ref([]);
const sender = ref(backend.model.call.defaultSender(props.instance.groupCall) || backend.session.peekMyId());

async function loadSenders() {
  const {peerIds} = await backend.calls.getGroupCallJoinAs(props.instance.chatId.toPeerId(true));
  senders.value = peerIds;
  if(peerIds.length > 1) await loadPeerTitle(sender.value);
}

async function chooseSender() {
  try {
    const {default: choose} = await import('@components/groupCall/joinAsPopup');
    const selected = await choose({
      peers: senders.value,
      selectedPeerId: sender.value,
      titleLangKey: 'VoiceChat.SendAs.Title',
      aboutLangKey: 'VoiceChat.SendAs.About'
    });
    if(selected.remember) await backend.calls.setGroupSender(props.instance.id, selected.peerId);
    sender.value = selected.peerId;
    await loadPeerTitle(sender.value);
  } catch(reason) {
    if(reason) error.value = t('Error.AnError');
  }
}
const error = ref('');
const peerTitles = ref(new Map());
const stars = ref();
const showStars = ref(false);
const starsAmount = ref('');
const isEncrypted = computed(() => !!props.instance.e2e);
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
  const id = backend.model.call.messageSenderPeerId(message);
  if(!id) return t('VoiceChat.Status.You');
  return peerTitles.value.get(String(id)) || String(id);
}

async function loadPeerTitle(peerId) {
  if(!peerId || peerTitles.value.has(String(peerId))) return;
  try {
    const title = await getPeerTitle({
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
  const fromId = backend.model.call.messageSenderPeerId(message);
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
  messages.value = await backend.calls.getCachedGroupCallMessages(props.instance.id);
  messages.value.forEach(loadMessagePeerTitle);
}

async function loadPermissions() {
  if(props.instance.chatId === undefined) return;
  try {
    canManage.value = !!backend.model.peer.hasRights(await backend.peers.get(props.instance.chatId.toPeerId(true)), ChatRight.MANAGE_CALL);
  }
  catch(error) {
    canManage.value = false;
  }
}

async function loadStars() {
  if(isEncrypted.value) return;
  try {
    stars.value = await backend.calls.getGroupCallStars(props.instance.id);
    donorEntries().forEach((donor) => {
      if(donor.peerId) void loadPeerTitle(donor.peerId);
    });
  }
  catch(error) {
    void error;
  }
}

function starsTotal() {
  return backend.model.call.groupCallStarsDetails(stars.value)?.totalStars || 0;
}

function donorEntries() {
  return (backend.model.call.groupCallStarsDetails(stars.value)?.topDonors || []).slice(0, 5).map((donor, index) => ({
    key: `${donor.peerId ?? 'anonymous'}-${index}`,
    peerId: donor.peerId,
    amount: donor.stars
  }));
}

async function send() {
  const text = draft.value.trim();
  if(!text || sending.value) return;
  sending.value = true;
  error.value = '';
  try {
    const [message, markdownEntities] = parseMarkdown(text, [], false);
    const entities = mergeEntities(markdownEntities, parseEntities(message));
    const amount = canSendStars.value ? Math.max(0, Number(starsAmount.value) || 0) : 0;
    const textWithEntities = backend.model.entity.createTextWithEntities(message, entities);
    await backend.calls.sendGroupCallMessage(props.instance.id, {
      sendAsPeerId: senders.value.length > 1 ? sender.value : undefined,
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
  const fromId = backend.model.call.messageSenderPeerId(message);
  const selfId = await backend.session.getMyId();
  if(!canManage.value && (!fromId || !selfId || String(fromId) !== String(selfId))) return;
  error.value = '';
  try {
    await backend.calls.deleteGroupCallMessages(props.instance.id, [message.id]);
  }
  catch(err) {
    error.value = err?.message || 'Unable to delete message';
  }
}

async function deleteParticipantMessages(message) {
  const fromId = backend.model.call.messageSenderPeerId(message);
  if(!canManage.value || isEncrypted.value || !fromId) return;
  error.value = '';
  try {
    const {default: confirmationPopup} = await import('@components/confirmationPopup');
    await confirmationPopup({
      titleLangKey: 'VoiceChat.Chat.DeleteAll',
      descriptionLangKey: 'VoiceChat.Chat.DeleteAllConfirm',
      button: {langKey: 'Delete', isDanger: true}
    });
    await backend.calls.deleteGroupCallParticipantMessages(props.instance.id, fromId);
  }
  catch(err) {
    if(!err) return;
    error.value = err?.message || 'Unable to delete participant messages';
  }
}

onMounted(() => {
  i18n.subscribe(() => languageVersion.value++, lifecycle);
  lifecycle.onDispose(backend.events.on(BACKEND_EVENTS.GROUP_CALL_MESSAGE, onMessage));
  lifecycle.onDispose(backend.events.on(BACKEND_EVENTS.GROUP_CALL_MESSAGES_DELETED, onDeleted));
  void load();
  void loadPermissions();
  if(!isEncrypted.value && props.instance.chatId && backend.supports('calls.group.joinAs')) {
    loadSenders().catch(() => error.value = t('Error.AnError'));
  }
  void loadStars();
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
section.group-call-chat(aria-label="Group call chat")
  header.group-call-chat__header
    strong {{ t('VoiceChat.Chat.Title') }}
    span(v-if="isEncrypted") {{ t('VoiceChat.Chat.Encrypted') }}
    button.group-call-chat__stars-toggle(v-else type="button" :aria-expanded="showStars" @click="showStars = !showStars")
      Icon(name="star")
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
    StateBlock.group-call-chat__empty(
      v-if="!messages.length"
      kind="empty"
      compact
      :message="t('VoiceChat.Chat.Empty')"
    )
    article.group-call-chat__message(v-for="message in messages" :key="message.id")
      .group-call-chat__message-copy
        strong {{ senderTitle(message) }}
        div.group-call-chat__rich-text(dir="auto" :ref="(element) => renderMessage(element, message)")
      button.btn-icon.group-call-chat__delete(v-if="!isEncrypted" type="button" :aria-label="t('VoiceChat.Chat.Delete')" @click="deleteMessage(message)")
        Icon(name="delete")
      button.btn-icon.group-call-chat__delete-all(v-if="canManage && !isEncrypted && backend.model.call.messageSenderPeerId(message)" type="button" :aria-label="t('VoiceChat.Chat.DeleteAll')" @click="deleteParticipantMessages(message)")
        Icon(name="delete")
  p.group-call-chat__error(v-if="error" role="alert") {{ error }}
  button.group-call-chat__stars-toggle(v-if="senders.length > 1" type="button" @click="chooseSender" data-testid="call-sender")
    Icon(name="user")
    span {{ t('VoiceChat.SendAs.Title') }} {{ peerTitles.get(String(sender)) }}
  form.group-call-chat__composer(@submit.prevent="send")
    input(type="text" v-model="draft" :disabled="sending" :placeholder="t('VoiceChat.Chat.Placeholder')" :aria-label="t('VoiceChat.Chat.Placeholder')")
    input.group-call-chat__stars-input(v-if="canSendStars" type="number" min="0" step="1" inputmode="numeric" v-model="starsAmount" :disabled="sending" :placeholder="t('VoiceChat.Stars.Amount')" :aria-label="t('VoiceChat.Stars.Amount')")
    button.btn-icon(type="submit" :disabled="sending || !draft.trim()" :aria-label="t('VoiceChat.Chat.Send')")
      Icon(name="send")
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
