<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import CheckCircle from '@/vue/common/display/CheckCircle.vue';
import Icon from '@/vue/common/display/Icon.vue';
import Row from '@/vue/common/layout/Row.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import SearchInput from '@/vue/common/inputs/SearchInput.vue';
import PeerSelectorRow from '@components/vueTabs/PeerSelectorRow.vue';
import {createPeerSelectorController} from '@components/vueTabs/peerSelectorController';
import backend, {BACKEND_EVENTS} from '@backend';

const props = defineProps({
  actions: {type: Function, required: false},
  badge: {type: Function, required: false},
  checkboxSide: {type: String, default: 'left'},
  controllerFactory: {type: Function, required: false},
  emptyKey: {type: String, default: 'NoContacts'},
  extraItems: {type: Array, default: () => []},
  extraSectionKey: {type: String, required: false},
  middleware: {type: [Function, Object], required: true},
  multiSelect: {type: Boolean, default: true},
  options: {type: Object, required: true},
  peersAdapter: {type: Object, required: false},
  placeholder: {type: String, default: 'SearchPlaceholder'},
  sectionTitles: {type: Object, required: false},
  subtitle: {type: Function, required: false}
});
const emit = defineEmits(['action', 'activate', 'change', 'limit']);
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const scroller = shallowRef();
const createController = props.controllerFactory || createPeerSelectorController;
const controller = createController({...props.options, onLimitReached: () => emit('limit')});
const LOADING_DELAY_MS = 180;
const REFRESH_COALESCE_MS = 500;
const snapshot = shallowRef(controller.getSnapshot());
const showLoading = ref(false);
let loadingTimer;
let refreshTimer;
let unsubscribe;
const rootListeners = [];

function clearLoadingTimer() {
  if(loadingTimer !== undefined) {
    window.clearTimeout(loadingTimer);
    loadingTimer = undefined;
  }
}

function clearRefreshTimer() {
  if(refreshTimer !== undefined) {
    window.clearTimeout(refreshTimer);
    refreshTimer = undefined;
  }
}

function scheduleBackgroundRefresh() {
  if(lifecycle.disposed || refreshTimer !== undefined) {
    return;
  }
  refreshTimer = window.setTimeout(() => {
    refreshTimer = undefined;
    if(!lifecycle.disposed) {
      void controller.refresh({preserveRows: true});
    }
  }, REFRESH_COALESCE_MS);
}

function updateLoadingIndicator(isLoading) {
  clearLoadingTimer();
  if(!isLoading) {
    showLoading.value = false;
    return;
  }
  loadingTimer = window.setTimeout(() => {
    loadingTimer = undefined;
    if(!lifecycle.disposed && snapshot.value.loading) showLoading.value = true;
  }, LOADING_DELAY_MS);
}

function getSubscribedEvents(peerTypes = ['contacts']) {
  const events = [];
  if(peerTypes.includes('channelParticipants') || peerTypes.includes('channelParticipantsContacts')) {
    events.push(BACKEND_EVENTS.CHAT_PARTICIPANT, BACKEND_EVENTS.CHAT_FULL_UPDATE);
  }
  if(peerTypes.includes('contacts') || peerTypes.includes('channelParticipantsContacts')) {
    events.push(BACKEND_EVENTS.CONTACTS_UPDATE);
  }
  if(peerTypes.includes('dialogs')) {
    events.push(BACKEND_EVENTS.DIALOGS_MULTIUPDATE);
  }
  return events;
}

const selected = computed(() => new Set(snapshot.value.selected));

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

function getSectionHeaderKey(row, index) {
  const section = row?.section;
  if(!section || !props.sectionTitles?.[section]) return '';
  if(index === 0 || snapshot.value.rows[index - 1]?.section !== section) {
    return props.sectionTitles[section];
  }
  return '';
}

function onScroll() {
  if(!scroller.value || snapshot.value.loading || snapshot.value.isEnd) return;
  if(scroller.value.scrollTop + scroller.value.clientHeight >= scroller.value.scrollHeight - 120) void controller.loadMore();
}

function toggle(key) {
  if(controller.toggle(key)) emit('change', controller.getSnapshot().selected);
}

function retry() {
  void controller.loadMore();
}

defineExpose({controller, refresh: (refreshOptions) => controller.refresh(refreshOptions)});
i18n.subscribe(() => languageVersion.value++, lifecycle);
onMounted(() => {
  unsubscribe = controller.subscribe((nextSnapshot) => {
    snapshot.value = nextSnapshot;
    updateLoadingIndicator(nextSnapshot.loading);
  });
  const eventSource = props.options.eventSource || backend.events;
  const peerTypes = props.options.peerTypes?.length ? props.options.peerTypes : ['contacts'];
  const channelPeerId = props.options.channelPeerId;
  for(const event of getSubscribedEvents(peerTypes)) {
    const listener = (payload) => {
      if(event === BACKEND_EVENTS.CHAT_PARTICIPANT) {
        const details = backend.model.participant.updateDetails(payload);
        if(channelPeerId !== undefined && details?.chatPeerId !== undefined && details.chatPeerId !== channelPeerId) {
          return;
        }
        void controller.refresh({preserveRows: true});
        return;
      }
      if(event === BACKEND_EVENTS.CHAT_FULL_UPDATE) {
        if(channelPeerId !== undefined && payload !== undefined && Number(payload).toPeerId(true) !== channelPeerId) {
          return;
        }
        void controller.refresh({preserveRows: true});
        return;
      }
      scheduleBackgroundRefresh();
    };
    rootListeners.push(eventSource.on(event, listener));
  }
  props.middleware.onClean(() => controller.destroy());
  void controller.loadMore();
});
onBeforeUnmount(() => {
  clearLoadingTimer();
  clearRefreshTimer();
  unsubscribe?.();
  rootListeners.forEach((unsubscribe) => unsubscribe());
  rootListeners.length = 0;
  controller.destroy();
  lifecycle.dispose();
});
</script>

<template lang="pug">
.peer-selector(data-testid="peer-selector")
  .peer-selector-search
    SearchInput(
      :model-value="snapshot.query"
      :aria-label="t(placeholder)"
      :placeholder="t(placeholder)"
      input-test-id="peer-selector-search"
      @update:model-value="controller.setQuery($event)"
    )
  Stack(v-if="extraItems.length" gap="none")
    SectionHeader(v-if="extraSectionKey" variant="muted" :title="t(extraSectionKey)")
    Row(
      v-for="item in extraItems"
      :key="item.key"
      clickable
      role="checkbox"
      :aria-checked="selected.has(item.key)"
      :selected="selected.has(item.key)"
      :title="t(item.text)"
      :subtitle="item.statusLangKey ? t(item.statusLangKey) : ''"
      :test-id="`peer-selector-extra-${item.key}`"
      @click="toggle(item.key)"
    )
      template(#leading="")
        Icon(:name="item.icon" size="xl" accent)
      template(#trailing="")
        CheckCircle(:checked="selected.has(item.key)")
  .peer-selector-scroll(ref="scroller" tabindex="0" @scroll.passive="onScroll")
    template(v-for="(row, index) in snapshot.rows" :key="row.peerId")
      SectionHeader(
        v-if="getSectionHeaderKey(row, index)"
        :title="t(getSectionHeaderKey(row, index))"
        :divider="index > 0"
        :test-id="`peer-selector-section-${row.section}`"
      )
      PeerSelectorRow(
        :actions="actions?.(row) || []"
        :badge="badge?.(row)"
        :checkbox-side="checkboxSide"
        :middleware="middleware"
        :multi-select="multiSelect"
        :peers-adapter="peersAdapter"
        :row="row"
        :selected="selected.has(row.peerId)"
        :subtitle="subtitle?.(row)"
        @action="(key, selectedRow) => emit('action', key, selectedRow)"
        @activate="emit('activate', row)"
        @toggle="toggle"
      )
    StateBlock(
      v-if="showLoading"
      kind="loading"
      :compact="snapshot.rows.length > 0"
      :message="t('Loading')"
      test-id="peer-selector-loading"
    )
    StateBlock(
      v-else-if="snapshot.error"
      kind="error"
      :message="t('Error')"
      :action-label="t('Retry')"
      test-id="peer-selector-error"
      @action="retry"
    )
    StateBlock(
      v-else-if="snapshot.isEnd && !snapshot.rows.length"
      kind="empty"
      :message="t(emptyKey)"
      test-id="peer-selector-empty"
    )
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.peer-selector {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.peer-selector-search {
  display: flex;
  flex: 0 0 auto;
  padding: var(--ds-space-2) var(--ds-space-3-5);
}

.peer-selector-scroll {
  flex: 1 1 0;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-block-end: var(--ds-space-16);
}

@media (max-width: bp.$mobile-max) {
  .peer-selector-search {
    margin-inline: var(--ds-space-2-5);
  }
}
</style>
