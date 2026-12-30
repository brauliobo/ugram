<script setup>
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import multimodalController from '@/ugram/multimodal/controller';
import Badge from '@/vue/common/display/Badge.vue';
import TogglePill from '@/vue/common/buttons/TogglePill.vue';

const KIND_LABELS = {
  saved: 'Saved',
  bot: 'Bot',
  channel: 'Channel',
  group: 'Group',
  user: 'User'
};

const KIND_TONES = {
  bot: 'accent',
  channel: 'success',
  saved: 'warn'
};

const props = defineProps({
  mode: {type: String, default: 'single'},
  modelValue: {type: [Object, Array, String, Number], default: null},
  peers: {type: Array, default: null},
  placeholder: {type: String, default: 'Search chats, groups, channels…'},
  emptyLabel: {type: String, default: 'No Telegram chats found'},
  selectLabel: {type: String, default: 'Select Telegram chat…'},
  addLabel: {type: String, default: '+ Add chat or channel'},
  kindHint: {type: String, default: ''},
  requireSendPermission: {type: Boolean, default: false},
  testId: {type: String, default: 'telegram-peer-picker'}
});

const emit = defineEmits(['update:modelValue', 'change']);

const isOpen = ref(false);
const searchQuery = ref('');
const manualPeerInput = ref('');
const manualPeerTitle = ref('');
const loading = ref(false);
const loadError = ref('');
const loadedPeers = ref([]);
const hasFetchedOnce = ref(false);
let pendingForceRefresh = false;
let unmounted = false;

const isMulti = computed(() => props.mode === 'multi');

function normalizePeerId(raw) {
  if(raw === null || raw === undefined || raw === '') return null;
  if(typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const str = String(raw).trim();
  if(!str) return null;
  if(/^-?\d+$/.test(str)) {
    const num = Number(str);
    if(Number.isSafeInteger(num)) return num;
  }
  return str;
}

function normalizePeerEntry(entry) {
  if(entry === null || entry === undefined || entry === '') return null;
  if(typeof entry === 'object') {
    const peerId = normalizePeerId(entry.peerId ?? entry.id);
    if(peerId === null) return null;
    return {
      peerId,
      title: typeof entry.title === 'string' && entry.title.trim() ? entry.title.trim() : `Chat ${peerId}`,
      kind: typeof entry.kind === 'string' ? entry.kind : '',
      username: typeof entry.username === 'string' ? entry.username : '',
      canSend: entry.canSend !== false
    };
  }
  const peerId = normalizePeerId(entry);
  if(peerId === null) return null;
  return {peerId, title: `Chat ${peerId}`, kind: '', username: '', canSend: true};
}

const availablePeers = computed(() => {
  const map = new Map();
  const propList = Array.isArray(props.peers) ? props.peers : [];
  for(const p of propList) {
    const norm = normalizePeerEntry(p);
    if(norm) map.set(String(norm.peerId), norm);
  }
  for(const p of loadedPeers.value) {
    const norm = normalizePeerEntry(p);
    if(norm) map.set(String(norm.peerId), norm);
  }
  return Array.from(map.values());
});

const peerLookup = computed(() => {
  const map = new Map();
  for(const p of availablePeers.value) {
    map.set(String(p.peerId), p);
  }
  return map;
});

const selectedList = computed(() => {
  const rawList = isMulti.value
    ? (Array.isArray(props.modelValue) ? props.modelValue : [])
    : (props.modelValue ? [props.modelValue] : []);
  const out = [];
  const seen = new Set();
  for(const raw of rawList) {
    const norm = normalizePeerEntry(raw);
    if(!norm) continue;
    const key = String(norm.peerId);
    if(seen.has(key)) continue;
    seen.add(key);
    const known = peerLookup.value.get(key);
    out.push({
      peerId: norm.peerId,
      title: (norm.title && norm.title !== `Chat ${norm.peerId}`) ? norm.title : (known?.title || norm.title),
      kind: norm.kind || known?.kind || '',
      username: norm.username || known?.username || ''
    });
  }
  return out;
});

const selectedKeys = computed(() => new Set(selectedList.value.map((p) => String(p.peerId))));

const filteredPeers = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  const list = availablePeers.value.filter((peer) => {
    if(props.requireSendPermission && peer.canSend === false) {
      return false;
    }
    if(!q) return true;
    const title = (peer.title || '').toLowerCase();
    const username = (peer.username || '').toLowerCase();
    const kind = (peer.kind || '').toLowerCase();
    const idStr = String(peer.peerId).toLowerCase();
    return title.includes(q) || username.includes(q) || kind.includes(q) || idStr.includes(q);
  });

  if(props.kindHint) {
    const hint = props.kindHint.toLowerCase();
    return list.slice().sort((a, b) => {
      const aMatch = a.kind === hint ? 0 : 1;
      const bMatch = b.kind === hint ? 0 : 1;
      if(aMatch !== bMatch) return aMatch - bMatch;
      return 0;
    });
  }
  return list;
});

function kindLabel(kind) {
  return KIND_LABELS[kind] || 'Chat';
}

function kindTone(kind) {
  return KIND_TONES[kind] || 'neutral';
}

function isSelected(peerId) {
  return selectedKeys.value.has(String(peerId));
}

async function fetchPeers(force = false) {
  if(loading.value) {
    if(force) {
      pendingForceRefresh = true;
    }
    return;
  }
  if(hasFetchedOnce.value && !force && availablePeers.value.length > 0) return;
  loading.value = true;
  loadError.value = '';
  try {
    do {
      pendingForceRefresh = false;
      const res = await multimodalController.listTelegramPeers();
      if(unmounted) return;
      const peers = Array.isArray(res?.peers) ? res.peers : [];
      loadedPeers.value = peers;
      hasFetchedOnce.value = true;
      loadError.value = res?.error ? String(res.error) : '';
    } while(pendingForceRefresh && !unmounted);
  } catch(err) {
    if(!unmounted) {
      loadError.value = err?.message || 'Unable to load Telegram chats';
    }
  } finally {
    loading.value = false;
    if(pendingForceRefresh && !unmounted) {
      pendingForceRefresh = false;
      void fetchPeers(true);
    }
  }
}

function toggleOpen() {
  isOpen.value = !isOpen.value;
  if(isOpen.value) {
    void fetchPeers(false);
  }
}

function closeDropdown() {
  isOpen.value = false;
}

function refreshPeers() {
  void fetchPeers(true);
}

function emitSelection(nextValue) {
  emit('update:modelValue', nextValue);
  emit('change', nextValue);
}

function selectPeer(peer) {
  const entry = {
    peerId: peer.peerId,
    title: peer.title || `Chat ${peer.peerId}`,
    kind: peer.kind || '',
    username: peer.username || ''
  };
  if(isMulti.value) {
    const key = String(entry.peerId);
    const exists = selectedKeys.value.has(key);
    const next = exists
      ? selectedList.value.filter((p) => String(p.peerId) !== key)
      : [...selectedList.value, entry];
    emitSelection(next);
  } else {
    emitSelection(entry);
    isOpen.value = false;
  }
}

function removePeer(peerId) {
  if(isMulti.value) {
    const key = String(peerId);
    const next = selectedList.value.filter((p) => String(p.peerId) !== key);
    emitSelection(next);
  } else {
    emitSelection(null);
  }
}

function onSearchInput(event) {
  searchQuery.value = event.target?.value || '';
}

function onManualIdInput(event) {
  manualPeerInput.value = event.target?.value || '';
}

function onManualTitleInput(event) {
  manualPeerTitle.value = event.target?.value || '';
}

function addManualPeer() {
  const peerId = normalizePeerId(manualPeerInput.value);
  if(peerId === null) return;
  const title = manualPeerTitle.value.trim() || `Chat ${peerId}`;
  const entry = {
    peerId,
    title,
    kind: Number(peerId) < 0 ? 'channel' : 'user',
    username: ''
  };
  if(isMulti.value) {
    const key = String(peerId);
    if(!selectedKeys.value.has(key)) {
      emitSelection([...selectedList.value, entry]);
    }
  } else {
    emitSelection(entry);
    isOpen.value = false;
  }
  manualPeerInput.value = '';
  manualPeerTitle.value = '';
}

watch(() => props.peers, (nextPeers) => {
  if(Array.isArray(nextPeers) && nextPeers.length > 0 && loadedPeers.value.length === 0) {
    loadedPeers.value = nextPeers.slice();
  }
}, {immediate: true});

onMounted(() => {
  if(Array.isArray(props.peers) && props.peers.length > 0) {
    loadedPeers.value = props.peers.slice();
  }
});

onBeforeUnmount(() => {
  unmounted = true;
  pendingForceRefresh = false;
});
</script>

<template lang="pug">
.ugram-peer-picker(:data-testid="testId" :data-picker-mode="mode")
  .ugram-peer-picker__selected
    template(v-if="selectedList.length > 0")
      TogglePill(
        v-for="peer in selectedList"
        :key="String(peer.peerId)"
        variant="subtle"
        size="sm"
        :removable="true"
        :label="peer.title"
        :remove-label="`Remove ${peer.title}`"
        remove-test-id="peer-remove"
        :data-selected-peer="String(peer.peerId)"
        @remove="removePeer(peer.peerId)"
      )
        template(#prefix)
          Badge(v-if="peer.kind" :tone="kindTone(peer.kind)" :text="kindLabel(peer.kind)")

    button.ugram-peer-picker__trigger(
      type="button"
      data-peer-picker-toggle=""
      :aria-expanded="isOpen ? 'true' : 'false'"
      @click="toggleOpen"
    )
      span {{ isMulti ? addLabel : (selectedList.length > 0 ? 'Change' : selectLabel) }}

  .ugram-peer-picker__dropdown.ds-popover(v-if="isOpen" data-peer-picker-dropdown="")
    .ugram-peer-picker__toolbar
      .ugram-peer-picker__search-wrap
        svg.ugram-peer-picker__search-icon(viewBox="0 0 24 24" width="14" height="14" aria-hidden="true")
          circle(cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2")
          path(d="M20 20l-3.5-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round")
        input.ugram-peer-picker__search(
          type="search"
          data-peer-picker-search=""
          :value="searchQuery"
          :placeholder="placeholder"
          aria-label="Search Telegram peers"
          @input="onSearchInput"
        )
      button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--subtle(
        type="button"
        data-peer-picker-refresh=""
        :disabled="loading"
        title="Refresh Telegram chats"
        @click="refreshPeers"
      )
        span {{ loading ? '…' : 'Refresh' }}
      button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--ghost(
        type="button"
        data-peer-picker-close=""
        aria-label="Close picker"
        @click="closeDropdown"
      )
        span Done

    p.ugram-peer-picker__status(v-if="loading && filteredPeers.length === 0") Loading Telegram chats…
    p.ugram-peer-picker__error(v-if="loadError") {{ loadError }}

    .ugram-peer-picker__list(role="listbox" :aria-multiselectable="isMulti ? 'true' : 'false'")
      p.ugram-peer-picker__empty(v-if="!loading && filteredPeers.length === 0") {{ emptyLabel }}
      button.ugram-peer-option(
        v-for="peer in filteredPeers"
        :key="String(peer.peerId)"
        type="button"
        role="option"
        :aria-selected="isSelected(peer.peerId) ? 'true' : 'false'"
        :class="{'is-selected': isSelected(peer.peerId)}"
        :data-peer-option="String(peer.peerId)"
        @click="selectPeer(peer)"
      )
        span.ugram-peer-option__check(aria-hidden="true") {{ isSelected(peer.peerId) ? '✓' : '' }}
        span.ugram-peer-option__main
          span.ugram-peer-option__title {{ peer.title }}
          span.ugram-peer-option__sub(v-if="peer.username") @{{ peer.username }}
        Badge(:tone="kindTone(peer.kind)" :text="kindLabel(peer.kind)")

    .ugram-peer-picker__manual
      input.ds-field__control.ugram-peer-picker__manual-input(
        type="text"
        data-peer-manual-input=""
        :value="manualPeerInput"
        placeholder="Manual peer ID (e.g. -100123456)"
        aria-label="Manual Telegram peer ID"
        @input="onManualIdInput"
        @keydown.enter.prevent="addManualPeer"
      )
      input.ds-field__control.ugram-peer-picker__manual-title(
        type="text"
        data-peer-manual-title=""
        :value="manualPeerTitle"
        placeholder="Label (optional)"
        aria-label="Manual peer label"
        @input="onManualTitleInput"
        @keydown.enter.prevent="addManualPeer"
      )
      button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--subtle(
        type="button"
        data-peer-manual-add=""
        :disabled="!manualPeerInput.trim()"
        @click="addManualPeer"
      )
        span Add
</template>
