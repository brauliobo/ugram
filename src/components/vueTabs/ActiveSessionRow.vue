<script setup lang="ts">
import {onBeforeUnmount, ref} from 'vue';
import type {Middleware} from '@helpers/middleware';
import {formatDateAccordingToTodayNew} from '@helpers/date';
import type {ActiveSessionRow as ActiveSessionRowState, ActiveWebSessionRow} from '@components/vueTabs/activeSessionsModel';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';

type SessionRowState = ActiveSessionRowState | ActiveWebSessionRow;

const props = defineProps<{
  row: SessionRowState,
  middleware: Middleware,
  avatarSize?: number
}>();

const emit = defineEmits<{
  activate: [row: SessionRowState],
  contextmenu: [event: MouseEvent, row: SessionRowState]
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

function t(key: Parameters<typeof i18nAdapter.t>[0]) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function handleKeydown(event: KeyboardEvent) {
  if(!props.row.interactive || (event.key !== 'Enter' && event.key !== ' ')) return;

  event.preventDefault();
  emit('activate', props.row);
}

function handleClick() {
  if(!props.row.interactive || ('disabled' in props.row && props.row.disabled)) return;
  emit('activate', props.row);
}

function rowTestId() {
  if(props.row.kind === 'web') return 'active-web-session-row';
  return props.row.current ? 'active-session-current' : 'active-session-row';
}

function dateText(timestamp: number | undefined) {
  return timestamp ? formatDateAccordingToTodayNew(new Date(timestamp * 1000)).textContent || '' : '';
}

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.row.row-clickable.hover-effect.session-row.row-with-padding(
  :class="{ 'is-disabled': 'disabled' in row && row.disabled }"
  :data-testid="rowTestId()"
  :data-session-id="row.id"
  :data-hash="row.kind === 'web' ? row.id : row.hash"
  :data-business-bot="row.kind === 'connectedBot' ? String(row.connectedBot?.bot_id) : undefined"
  :data-peer-id="row.peerId"
  :role="row.interactive ? 'button' : undefined"
  :tabindex="row.interactive ? 0 : undefined"
  @click="handleClick"
  @keydown="handleKeydown"
  @contextmenu="emit('contextmenu', $event, row)"
)
  .row-media(v-if="row.peerId" :class="`row-media-${avatarSize || (row.kind === 'web' ? 'big' : '40')}`")
    SessionAvatar(:peer-id="row.peerId" :size="avatarSize || (row.kind === 'web' ? 48 : 40)" :middleware="middleware")
  .row-title-row.row-row
    .row-title
      SessionPeerTitle(v-if="row.peerId" :peer-id="row.peerId" :username="row.kind === 'connectedBot'")
      template(v-else) {{ row.title }}
    .row-title.row-title-right(v-if="row.dateTimestamp") {{ dateText(row.dateTimestamp) }}
  .row-midtitle(v-if="row.details") {{ row.details }}
  .row-subtitle(v-if="row.subtitle || row.subtitleLangKey")
    template(v-if="row.subtitleLangKey") {{ t(row.subtitleLangKey) }}
    template(v-else) {{ row.subtitle }}
</template>
