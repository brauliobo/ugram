<script setup>
import {onBeforeUnmount, onMounted, ref, nextTick} from 'vue';
import {getPlatformShell} from '@/ugram/platform';
import {wrapCallDuration} from '@components/wrappers/wrapDuration';
import {ObjectURLScope} from '@helpers/objectUrl';
import backend, {BACKEND_EVENTS} from '@backend';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import TextField from '@/vue/common/inputs/TextField.vue';

const props = defineProps({controller: Object, popupProps: Object});
const {userId, name} = props.popupProps;
const i18n = createI18nAdapter();
const t = (key) => i18n.t(key);
const busy = ref(false);
const loaded = ref(false);
const error = ref(false);
const chat = ref();
const draft = ref('');
const screen = ref('chat');
const history = ref();
const picker = ref();
const urls = new ObjectURLScope();
const typing = ref(false);
let typingExpiry;
let lastTyping = 0;
const selected = ref();
const durations = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 30, 60, 3600, 86400, 604800];
const colors = ['#fff', '#d5e6f3', '#2d5775', '#2f99c9'];

function fingerprint(value) {
  return value.slice(0, 64).match(/.{16}/g).map((line) => line.match(/../g).join(' ')).join('\n');
}

function picture(value) {
  return value.match(/../g).flatMap((byte) => [0, 2, 4, 6].map((bit) => colors[(parseInt(byte, 16) >> bit) & 3]));
}

async function run(task) {
  busy.value = true;
  error.value = false;
  try {
    await task();
  } catch{
    error.value = true;
  } finally {
    busy.value = false;
  }
}

async function refresh() {
  chat.value = await backend.secretChats.getChat(userId);
  loaded.value = true;
  const current = chat.value;
  if(!current || current.status === 'cancelled') {
    screen.value = 'chat';
    return;
  }
  await nextTick();
  if(history.value) history.value.scrollTop = history.value.scrollHeight;
  if(current?.status === 'active' && screen.value === 'chat' && !document.hidden &&
    current.messages.some((item) => !item.out && !item.read)) {
    await backend.secretChats.markRead(current.id);
  }
}

const unsubscribe = backend.events.on(BACKEND_EVENTS.SECRET_CHAT_UPDATE, (event) => {
  if(event.error) error.value = true;
  if(event.userId !== userId) return;
  clearTimeout(typingExpiry);
  typing.value = event.typing;
  if(event.typing) typingExpiry = setTimeout(() => typing.value = false, 6000);
  if(!event.typing) void refresh().catch(() => error.value = true);
});

function send(file) {
  if((!draft.value.trim() && !file) || busy.value) return;
  return run(async() => {
    await backend.secretChats.send({id: chat.value.id, text: draft.value, file});
    draft.value = '';
  });
}

function changeTimer(event) {
  const seconds = Number(event.target.value);
  event.target.value = chat.value.ttl;
  return run(() => backend.secretChats.setTimer(chat.value.id, seconds));
}

function saveFile(item) {
  return run(async() => {
    const file = await backend.secretChats.getFile(chat.value.id, item.id);
    await getPlatformShell().saveFile({blob: file, fileName: item.fileName, objectUrlScope: urls});
  });
}

function setTyping(value) {
  const now = Date.now();
  if(value ? now - lastTyping < 5000 : !lastTyping) return;
  lastTyping = value ? now : 0;
  void backend.secretChats.setTyping(chat.value.id, value).catch(() => error.value = true);
}

function remove() {
  return run(async() => {
    if(screen.value === 'message') {
      await backend.secretChats.deleteMessage(chat.value.id, selected.value);
      screen.value = 'chat';
      return;
    }
    await backend.secretChats.remove(chat.value.id, screen.value === 'report');
    props.controller.hide();
  });
}

function resume() {
  if(!document.hidden) void refresh().catch(() => error.value = true);
}

onMounted(() => {
  document.addEventListener('visibilitychange', resume);
  void run(refresh);
});
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', resume);
  clearTimeout(typingExpiry);
  urls.dispose();
  unsubscribe();
});
</script>

<template lang="pug">
PopupLayout.secret-chat(gap="md")
  template(#header="")
    Stack(direction="row" align="center")
      Button(variant="subtle" icon="close" icon-only :aria-label="t('Close')" @click="props.controller.requestClose()")
      strong {{ t('SecretChat') }} · {{ name }}
  Stack(gap="md")
    p(v-if="error" role="alert") {{ t('Error.AnError') }}
    p(v-if="busy" role="status") {{ t('Loading') }}
    template(v-if="loaded && !chat")
      p {{ t('EncryptedDescription1') }}
      Button(:disabled="busy" @click="run(() => backend.secretChats.start(userId))") {{ t('StartEncryptedChat') }}
    template(v-else-if="chat")
      template(v-if="screen === 'key'")
        .secret-picture
          span(v-for="(color, i) in picture(chat.picture)" :key="i" :style="{backgroundColor: color}")
        code.secret-code(dir="ltr") {{ fingerprint(chat.picture) }}
        p {{ t('EncryptionKeyDescription') }}
        Button(@click="screen = 'chat'; resume()") {{ t('Back') }}
      template(v-else-if="screen !== 'chat'")
        p {{ t(screen === 'message' ? 'SecretMessageDelete' : 'SecretChatDelete') }}
        Button(:disabled="busy" @click="remove") {{ t(screen === 'report' ? 'DeleteReportSpam' : 'Delete') }}
        Button(variant="ghost" @click="screen = 'chat'; resume()") {{ t('Cancel') }}
      template(v-else="")
        p(v-if="chat.status === 'waiting'") {{ t('EncryptedChatWaiting') }}
        p(v-if="chat.status === 'cancelled'") {{ t('EncryptedChatCancelled') }}
        template(v-if="chat.status === 'requested'")
          p {{ t('EncryptedChatRequested') }}
          Button(:disabled="busy" @click="run(() => backend.secretChats.accept(chat.id))") {{ t('Call.Accept') }}
        template(v-if="chat.status === 'active'")
          Button(variant="subtle" icon="lock" @click="screen = 'key'") {{ t('EncryptionKey') }}
          label.secret-timer
            span {{ t('AutoDeleteMessages.SectionTitle') }}
            select(:value="chat.ttl" :disabled="busy" @change="changeTimer")
              option(v-for="duration in durations" :key="duration" :value="duration") {{ duration ? wrapCallDuration(duration, true) : t('Off') }}
          p(v-if="!chat.messages.length") {{ t('EncryptedDescription1') }}
        .secret-history(ref="history" role="log")
          .secret-message(v-for="item in chat.messages" :key="item.id" :class="{out: item.out}")
            Button(v-if="item.fileName" variant="ghost" icon="download" :disabled="busy" @click="saveFile(item)") {{ item.fileName }}
            span(dir="auto") {{ item.text }}
            Button(v-if="chat.status === 'active'" size="xs" variant="ghost" icon-only icon="delete" :aria-label="t('Delete')" @click="selected = item.id; screen = 'message'")
            small(v-if="item.out" :aria-label="item.read ? t('PmRead') : undefined") {{ item.read ? '✓✓' : '✓' }}
        template(v-if="chat.status === 'active'")
          small(v-if="typing") {{ t('Peer.Activity.User.TypingText') }}
          input(ref="picker" type="file" hidden @change="send($event.target.files[0]); $event.target.value = ''")
          form.secret-compose(@submit.prevent="send()")
            Button(variant="subtle" icon="attach" icon-only :aria-label="t('Chat.Input.Attach')" :disabled="busy" @click="picker.click()")
            TextField(v-model="draft" :placeholder="t('Message')" :maxlength="4096" :disabled="busy" :spellcheck="false" @input="setTyping(!!$event.trim())" @blur="setTyping(false)")
            Button(type="submit" icon="send" icon-only :aria-label="t('Send')" :disabled="busy || !draft.trim()")
        Stack(direction="row" justify="center")
          Button(variant="ghost" @click="screen = 'delete'") {{ t('Delete') }}
          Button(v-if="chat.status === 'requested' || chat.status === 'active'" variant="ghost" @click="screen = 'report'") {{ t('DeleteReportSpam') }}
</template>

<style scoped>
.secret-chat {
  padding: var(--ds-space-4);
}
.secret-code {
  white-space: pre;
  text-align: center;
  letter-spacing: .04em;
}
.secret-picture {
  direction: ltr;
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  width: 11rem;
  aspect-ratio: 1;
  margin-inline: auto;
}
.secret-timer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: .5rem;
}
.secret-timer select {
  color: var(--primary-color);
  background: var(--surface-color);
  border: 0;
  font: inherit;
}
.secret-history {
  display: flex;
  flex-direction: column;
  max-height: 42dvh;
  overflow-y: auto;
  gap: var(--ds-space-2);
}
.secret-message {
  align-self: flex-start;
  padding: .5rem .75rem;
  max-width: 85%;
  border-radius: 1rem;
  background: var(--surface-color);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.out {
  --primary-color: var(--message-out-link-color);
  align-self: flex-end;
  background: var(--message-out-background-color);
}
small {
  margin-inline-start: .5rem;
  color: var(--primary-color);
}
.secret-compose {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--ds-space-2);
}
</style>
