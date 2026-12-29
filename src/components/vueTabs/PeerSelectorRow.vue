<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import usePeers from '@/vue/composables/usePeers';
import {getIconContent} from '@components/icon';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import getUserStatusString from '@components/wrappers/getUserStatusString';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';

const props = defineProps({
  actions: {type: Array, default: () => []},
  badge: {type: String, required: false},
  checkboxSide: {type: String, default: 'left'},
  managers: {type: Object, required: false},
  middleware: {type: [Function, Object], required: true},
  multiSelect: {type: Boolean, default: true},
  peersAdapter: {type: Object, required: false},
  row: {type: Object, required: true},
  selected: {type: Boolean, default: false},
  subtitle: {type: String, required: false}
});
const emit = defineEmits(['action', 'activate', 'toggle']);
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const {peer} = usePeers({adapter: props.peersAdapter});
const value = peer(() => props.row.peerId);
const menuOpen = ref(false);

const title = computed(() => {
  const current = value.value;
  if(!current) return String(props.row.peerId);
  if(current._ === 'user') {
    return [current.first_name, current.last_name].filter(Boolean).join(' ') || current.username || String(props.row.peerId);
  }
  return current.title || String(props.row.peerId);
});
const role = computed(() => {
  languageVersion.value;
  if(props.subtitle) return props.subtitle;
  const participant = props.row.participant;
  if(participant?._ === 'channelParticipantCreator' || participant?._ === 'chatParticipantCreator') return i18n.t('Creator');
  if(participant?._ === 'channelParticipantAdmin' || participant?._ === 'chatParticipantAdmin') return participant.rank || i18n.t('Admin');
  const current = value.value;
  if(current?._ === 'user') return getUserStatusString(current).textContent;
  if(current?._ === 'channel' || current?._ === 'chat' || current?._ === 'chatForbidden') {
    if(current._ === 'chatForbidden') return i18n.t('YouWereKicked');
    const count = current.participants_count || current.participants?.participants.length || 1;
    return i18n.t(current.pFlags?.broadcast ? 'Peer.Status.Subscribers' : 'Peer.Status.Member', [numberThousandSplitter(count)]);
  }
  return '';
});

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

function activate() {
  if(props.multiSelect) emit('toggle', props.row.peerId);
  else emit('activate', props.row);
}

i18n.subscribe(() => languageVersion.value++, lifecycle);
onBeforeUnmount(() => lifecycle.dispose());
</script>

<template lang="pug">
div.peer-selector-row-wrap(@keydown.esc="menuOpen = false")
  button.peer-selector-row.row.row-with-padding.hover-effect(
    type="button"
    :role="multiSelect ? 'checkbox' : undefined"
    :aria-checked="multiSelect ? selected : undefined"
    :data-peer-id="row.peerId"
    :data-testid="`peer-selector-row-${row.peerId}`"
    @click.stop="activate"
  )
    span.peer-selector-check.peer-selector-check-left(v-if="multiSelect && checkboxSide === 'left'" aria-hidden="true")
      span.tgico.tgico-check(v-if="selected") {{ getIconContent('check') }}
    .row-media.row-media-abitbigger
      SessionAvatar(:peer-id="row.peerId" :size="42" :middleware="middleware")
    .peer-selector-copy
      .peer-selector-title-row
        .peer-selector-title {{ title }}
        span.peer-selector-badge(v-if="badge") {{ badge }}
      .peer-selector-subtitle(v-if="role") {{ role }}
    span.peer-selector-check(v-if="multiSelect && checkboxSide === 'right'" aria-hidden="true")
      span.tgico.tgico-check(v-if="selected") {{ getIconContent('check') }}
  button.btn-icon.peer-selector-more(
    v-if="actions.length"
    type="button"
    :aria-expanded="menuOpen"
    :aria-label="t('More')"
    @click="menuOpen = !menuOpen"
  )
    span.tgico.tgico-more {{ getIconContent('more') }}
  .peer-selector-actions(v-if="menuOpen" role="menu")
    button.peer-selector-action(
      v-for="action in actions"
      :key="action.key"
      type="button"
      role="menuitem"
      :class="{'is-danger': action.danger}"
      @click="menuOpen = false; emit('action', action.key, row)"
    ) {{ t(action.label) }}
</template>

<style scoped>
.peer-selector-row-wrap {
  position: relative;
}

.peer-selector-row {
  align-items: center;
  background: transparent;
  border: 0;
  color: var(--primary-text-color);
  cursor: pointer;
  display: flex;
  gap: var(--ds-space-3);
  min-height: var(--ds-space-15);
  padding-inline-end: var(--ds-space-12);
  text-align: start;
  width: 100%;
}

.peer-selector-copy {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: var(--ds-space-0-5);
  min-width: 0;
}

.peer-selector-title-row {
  align-items: center;
  display: flex;
  gap: var(--ds-space-2);
  min-width: 0;
}

.peer-selector-title {
  color: var(--primary-text-color);
  flex: 1 1 auto;
  font-size: var(--type-body-size, var(--ds-text-xl));
  font-weight: var(--ds-weight-medium);
  line-height: 1.3;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.peer-selector-badge {
  color: var(--primary-color);
  flex: 0 0 auto;
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-medium);
  white-space: nowrap;
}

.peer-selector-subtitle {
  color: var(--secondary-text-color);
  font-size: var(--type-secondary-size, var(--ds-text-md));
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.peer-selector-check {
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

.peer-selector-check-left {
  margin-inline: 0 var(--ds-space-3);
}

[aria-checked="true"] .peer-selector-check {
  background: var(--primary-color);
  border-color: var(--primary-color);
  color: var(--ds-color-white);
}

.peer-selector-more {
  inset-inline-end: var(--ds-space-2);
  position: absolute;
  top: var(--ds-space-2-5);
}

.peer-selector-actions {
  background: var(--surface-color);
  border-radius: var(--ds-radius-md-lg);
  box-shadow: 0 var(--ds-space-1) var(--ds-space-4) var(--ds-black-20);
  display: grid;
  inset-inline-end: var(--ds-space-2);
  min-width: var(--ds-size-160);
  overflow: hidden;
  position: absolute;
  top: var(--ds-space-12);
  z-index: 4;
}

.peer-selector-action {
  background: transparent;
  border: 0;
  color: var(--primary-text-color);
  padding: var(--ds-space-3) var(--ds-space-4);
  text-align: start;
}

.peer-selector-action:hover,
.peer-selector-action:focus-visible {
  background: var(--ds-hover-surface);
}

.peer-selector-action.is-danger {
  color: var(--danger-color);
}
</style>
