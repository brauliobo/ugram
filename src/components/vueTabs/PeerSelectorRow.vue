<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import usePeers from '@/vue/composables/usePeers';
import DsActionMenu from '@/vue/common/DsActionMenu.vue';
import DsCheckCircle from '@/vue/common/DsCheckCircle.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsRow from '@/vue/common/DsRow.vue';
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
  if(!props.badge) {
    if(participant?._ === 'channelParticipantCreator' || participant?._ === 'chatParticipantCreator') return i18n.t('Creator');
    if(participant?._ === 'channelParticipantAdmin' || participant?._ === 'chatParticipantAdmin') return participant.rank || i18n.t('Admin');
  }
  const current = value.value;
  if(current?._ === 'user') return getUserStatusString(current).textContent;
  if(current?._ === 'channel' || current?._ === 'chat' || current?._ === 'chatForbidden') {
    if(current._ === 'chatForbidden') return i18n.t('YouWereKicked');
    const count = current.participants_count || current.participants?.participants.length || 1;
    return i18n.t(current.pFlags?.broadcast ? 'Peer.Status.Subscribers' : 'Peer.Status.Member', [numberThousandSplitter(count)]);
  }
  return '';
});

const menuItems = computed(() => props.actions.map((action) => ({
  key: action.key,
  label: t(action.label),
  danger: action.danger
})));

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

function activate() {
  if(props.multiSelect) emit('toggle', props.row.peerId);
  else emit('activate', props.row);
}

function onSelectAction(item) {
  emit('action', item.key, props.row);
}

i18n.subscribe(() => languageVersion.value++, lifecycle);
onBeforeUnmount(() => lifecycle.dispose());
</script>

<template lang="pug">
.peer-selector-row-wrap
  DsRow.peer-selector-row(
    clickable
    single-line
    :title="title"
    :subtitle="role"
    :badge="badge"
    :selected="multiSelect && selected"
    :role="multiSelect ? 'checkbox' : undefined"
    :aria-checked="multiSelect ? selected : undefined"
    :data-peer-id="row.peerId"
    :test-id="`peer-selector-row-${row.peerId}`"
    :class="{'has-actions': actions.length > 0}"
    @click.stop="activate"
  )
    template(#leading="")
      DsCheckCircle(v-if="multiSelect && checkboxSide === 'left'" :checked="selected")
      SessionAvatar(:peer-id="row.peerId" :size="42" :middleware="middleware")
    template(v-if="multiSelect && checkboxSide === 'right'" #trailing="")
      DsCheckCircle(:checked="selected")
  button.btn-icon.peer-selector-more(
    v-if="actions.length"
    type="button"
    :aria-expanded="menuOpen"
    :aria-label="t('More')"
    @click.stop="menuOpen = !menuOpen"
  )
    DsIcon(name="more" size="lg")
  DsActionMenu(
    :open="menuOpen"
    :items="menuItems"
    align="end"
    position="bottom"
    @select="onSelectAction"
    @close="menuOpen = false"
  )
</template>

<style scoped>
.peer-selector-row-wrap {
  position: relative;
  padding-inline: var(--ds-space-2);
}

.peer-selector-row {
  min-height: var(--ds-space-15);
  padding: var(--ds-space-2) var(--ds-space-2-5);
}

.peer-selector-row.has-actions {
  padding-inline-end: var(--ds-space-11);
}

.peer-selector-more {
  align-items: center;
  color: var(--secondary-text-color);
  display: inline-flex;
  height: var(--ds-space-9);
  inset-inline-end: var(--ds-space-3);
  justify-content: center;
  position: absolute;
  top: var(--ds-pct-50);
  transform: translateY(var(--ds-pct-neg-50));
  width: var(--ds-space-9);
}
</style>
