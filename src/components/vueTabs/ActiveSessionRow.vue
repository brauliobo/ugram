<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {formatDateAccordingToTodayNew} from '@helpers/date';
import Row from '@/vue/common/layout/Row.vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import {ACTIVE_SESSION_ROW_KIND} from '@components/vueTabs/activeSessionsModel';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import backend from '@backend';

const props = defineProps({
  row: {type: Object, required: true},
  middleware: {type: [Function, Object], required: true},
  avatarSize: {type: Number, required: false}
});
const emit = defineEmits(['activate', 'contextmenu']);
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const isInteractive = computed(() => Boolean(props.row.interactive && !props.row.disabled));

function handleClick() {
  if(!isInteractive.value) return;
  emit('activate', props.row);
}

function handleContextMenu(event) {
  if(!isInteractive.value) return;
  emit('contextmenu', event, props.row);
}

function rowTestId() {
  if(props.row.kind === ACTIVE_SESSION_ROW_KIND.WEB) return 'active-web-session-row';
  return props.row.current ? 'active-session-current' : 'active-session-row';
}

function dateText(timestamp) {
  return timestamp ? formatDateAccordingToTodayNew(new Date(timestamp * 1000)).textContent || '' : '';
}

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
Row.session-row(
  :clickable="Boolean(row.interactive)"
  :disabled="Boolean(row.disabled)"
  :test-id="rowTestId()"
  :data-session-id="row.id"
  :data-hash="row.kind === ACTIVE_SESSION_ROW_KIND.WEB ? row.id : row.hash"
  :data-business-bot="row.kind === ACTIVE_SESSION_ROW_KIND.BUSINESS_BOT ? String(backend.model.peer.connectedBot(row.connectedBot)?.peerId?.toUserId()) : undefined"
  :data-peer-id="row.peerId"
  @click="handleClick"
  @contextmenu="handleContextMenu"
)
  template(v-if="row.peerId" #leading="")
    SessionAvatar(:peer-id="row.peerId" :size="avatarSize || (row.kind === ACTIVE_SESSION_ROW_KIND.WEB ? 48 : 40)" :middleware="middleware")
  .session-row__title-row
    .session-row__title
      SessionPeerTitle(v-if="row.peerId" :peer-id="row.peerId" :username="row.kind === ACTIVE_SESSION_ROW_KIND.BUSINESS_BOT")
      template(v-else) {{ row.title }}
    span.session-row__date(v-if="row.dateTimestamp") {{ dateText(row.dateTimestamp) }}
  .session-row__details(v-if="row.details") {{ row.details }}
  .session-row__subtitle(v-if="row.subtitle || row.subtitleLangKey")
    template(v-if="row.subtitleLangKey") {{ t(row.subtitleLangKey) }}
    template(v-else) {{ row.subtitle }}
</template>

<style scoped>
.session-row__title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-2);
  width: 100%;
  min-width: 0;
}

.session-row__title {
  flex: 1 1 auto;
  min-width: 0;
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-snug);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.session-row__date {
  flex: 0 0 auto;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  white-space: nowrap;
}

.session-row__details {
  width: 100%;
  color: var(--primary-text-color);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-snug);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.session-row__subtitle {
  width: 100%;
  color: var(--secondary-text-color);
  font-size: var(--type-secondary-size);
  line-height: var(--type-secondary-leading);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
