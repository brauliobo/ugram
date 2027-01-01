<script setup>
import {computed, onBeforeUnmount, onMounted, reactive, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';
import SearchInput from '@/vue/common/inputs/SearchInput.vue';
import AdminRecentActionsLogEntry from '@components/vueTabs/AdminRecentActionsLogEntry.vue';
import AdminRecentActionsPeer from '@components/vueTabs/AdminRecentActionsPeer.vue';
import {createAdminRecentActionsController} from '@components/vueTabs/adminRecentActionsModel';
import {createAdminRecentActionsNavigation, createAdminRecentActionsPresentation} from '@components/vueTabs/adminRecentActionsPresentation';
import backend from '@backend';
import {toastNew} from '@components/toast';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: true},
  navigation: {type: Object, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const isForum = ref(false);
const snapshot = ref({
  logs: [],
  isReady: false,
  isLoading: false,
  isLoadingMore: false,
  isFiltersLoading: false,
  filtersOpen: false,
  committedFilters: null,
  draft: {
    search: '',
    selectedFlags: {},
    selectedAdmins: []
  },
  admins: [],
  adminCount: 0,
  reachedEnd: false,
  areAllExpanded: true,
  expandedLogIds: []
});
const expandedFilterGroups = reactive({});
const reports = reactive(new Set());

async function reportRemoval(log) {
  reports.add(log.id);
  try {
    const sent = await backend.chats.reportIncorrectRemoval(props.payload.channelId.toPeerId(true), log.filteredMessageId);
    if(sent) {
      toastNew({langPackKey: 'ChannelAntiSpamFalsePositiveReported'});
      return;
    }
  } catch(error) {
    console.error(error);
  }
  reports.delete(log.id);
  toastNew({langPackKey: 'Error.AnError'});
}

const controller = createAdminRecentActionsController({
  payload: props.payload
});
const presentation = createAdminRecentActionsPresentation();
const navigation = createAdminRecentActionsNavigation(props.navigation);
const filterGroups = controller.getFilterGroups();
let unsubscribe;

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function peerKey(peerId) {
  return String(peerId);
}

function isFlagSelected(flag) {
  return !!snapshot.value.draft.selectedFlags[flag];
}

function selectedCount(group) {
  return group.items.filter((item) => isFlagSelected(item.pFlag)).length;
}

function isAdminSelected(peerId) {
  return snapshot.value.draft.selectedAdmins.some((selected) => peerKey(selected) === peerKey(peerId));
}

function isAllAdminsSelected() {
  return snapshot.value.admins.length > 0 &&
    snapshot.value.draft.selectedAdmins.length === snapshot.value.admins.length &&
    snapshot.value.admins.every((peerId) => isAdminSelected(peerId));
}

const renderedEntries = computed(() => snapshot.value.logs.map((log) => {
  const entry = presentation.resolveEntry({
    channelId: props.payload.channelId,
    event: log,
    isBroadcast: props.payload.isBroadcast,
    isForum: isForum.value
  });
  return entry ? {log, entry} : undefined;
}).filter(Boolean));

function isLogExpanded(log) {
  return controller.isLogExpanded(log);
}

function onToggleLog(log) {
  controller.toggleLog(log);
}

function onToggleAll() {
  controller.toggleAll();
}

function onFilterGroupToggle(key) {
  expandedFilterGroups[key] = !expandedFilterGroups[key];
}

function onSearchInput(value) {
  controller.setSearch(typeof value === 'string' ? value : value.target.value);
}

function onApplyFilters() {
  void controller.applyFilters();
}

function onResetFilters() {
  void controller.resetFilters();
}

function onScroll() {
  const scrollable = props.tab.scrollable.container;
  if(scrollable.scrollHeight - scrollable.scrollTop - scrollable.clientHeight < 240) {
    void controller.fetchMore();
  }
}

function toggleFilters() {
  if(snapshot.value.filtersOpen) controller.closeFilters();
  else void controller.openFilters();
}

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

onMounted(() => {
  props.tab.container.classList.add('admin-recent-actions-container');
  props.tab.scrollable.container.addEventListener('scroll', onScroll, {passive: true});
  void backend.peers.get(props.payload.channelId.toPeerId(true)).then(backend.model.peer.isForum).then((value) => {
    isForum.value = value;
  });
  unsubscribe = controller.subscribe((nextSnapshot) => {
    snapshot.value = nextSnapshot;
  });
  void controller.load().catch((error) => console.error('admin recent actions load error', error));
});

onBeforeUnmount(() => {
  props.tab.scrollable.container.removeEventListener('scroll', onScroll);
  unsubscribe?.();
  controller.dispose();
  presentation.dispose();
  props.tab.container.classList.remove('admin-recent-actions-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
Teleport(:to="props.tab.header")
  Stack.admin-recent-actions-header-actions(direction="row" gap="none" align="center" role="toolbar" :aria-label="t('RecentActions')")
    button.btn-icon(
      v-if="snapshot.logs.length"
      type="button"
      data-testid="admin-recent-actions-expand-all"
      :aria-label="t('RecentActions')"
      :aria-pressed="snapshot.areAllExpanded"
      @click="onToggleAll"
    )
      Icon.tgico-plus(name="plus" size="lg")
    button.btn-icon(
      v-if="snapshot.logs.length || snapshot.committedFilters"
      type="button"
      data-testid="admin-recent-actions-filter"
      :aria-label="t('Search')"
      :aria-expanded="snapshot.filtersOpen"
      @click="toggleFilters"
    )
      Icon.tgico-filter(name="filter" size="lg")
    button.btn-icon(
      type="button"
      data-testid="admin-recent-actions-view-chat"
      :aria-label="t('ViewInChat')"
      @click="navigation.viewChat(payload)"
    )
      Icon.tgico-message(name="message" size="lg")
.admin-recent-actions-tab(
  data-testid="admin-recent-actions-tab"
  :data-ready="snapshot.isReady ? 'true' : 'false'"
  :aria-busy="snapshot.isLoading ? 'true' : 'false'"
)
  Stack.admin-recent-actions-list(gap="sm" data-testid="admin-recent-actions-list")
    .admin-empty-overlay(v-if="snapshot.isReady && !snapshot.logs.length" data-testid="admin-recent-actions-empty")
      StateBlock.admin-empty-card(
        kind="empty"
        icon="clipboard"
        :title="t(snapshot.committedFilters ? 'AdminRecentActionsPlaceholder.WithFilterTitle' : 'AdminRecentActionsPlaceholder.Title')"
        :message="t(snapshot.committedFilters ? 'AdminRecentActionsPlaceholder.WithFilterDescription' : 'AdminRecentActionsPlaceholder.Description')"
      )

    template(v-for="item in renderedEntries" :key="String(item.log.id)")
      AdminRecentActionsLogEntry(
        :channel-id="payload.channelId"
        :log="item.log"
        :entry="item.entry"
        :expanded="isLogExpanded(item.log)"
        :middleware="props.tab.middleware"
        :navigation="navigation"
        :presentation="presentation"
        @toggle="onToggleLog(item.log)"
      )

      Button(
        v-if="item.log.filteredMessageId && backend.supports('chats.admin')"
        variant="ghost"
        :disabled="reports.has(item.log.id)"
        test-id="report-removal"
        @click="reportRemoval(item.log)"
      ) {{ t('ChannelAntiSpamReportFalsePositive') }}

  .admin-filter-overlay(v-if="snapshot.filtersOpen" data-testid="admin-recent-actions-filter-overlay" @click.self="controller.closeFilters()")
    .admin-filter-container
      .admin-filter-backdrop
        .admin-filter-backdrop-fill
        .admin-filter-backdrop-extension
      Stack.admin-filter-card(gap="sm" data-testid="admin-recent-actions-filters")
        form.admin-filter-search(@submit.prevent="onApplyFilters")
          SearchInput(
            :model-value="snapshot.draft.search"
            :placeholder="t('Search')"
            :aria-label="t('Search')"
            input-test-id="admin-recent-actions-search"
            @update:model-value="onSearchInput"
          )
        .admin-recent-actions-filter-scroll
          SectionHeader(variant="muted" :title="t('AdminRecentActionsFilters.ByType')")
          div(v-for="group in filterGroups" :key="group.i18nKey")
            .admin-filter-row(@click="onFilterGroupToggle(group.i18nKey)")
              .admin-filter-checkbox-wrapper
                Checkbox.admin-filter-checkbox(
                  :checked="selectedCount(group) === group.items.length"
                  :indeterminate="selectedCount(group) > 0 && selectedCount(group) < group.items.length"
                  :aria-label="t(group.i18nKey)"
                  :stop-propagation="true"
                  @change="controller.toggleFlagGroup(group)"
                )
                .admin-filter-checkbox-click-area(@click.stop="controller.toggleFlagGroup(group)")
              .admin-filter-separator
              .admin-filter-label
                span {{ t(group.i18nKey) }}
                Stack.admin-recent-actions-filter-count(direction="row" gap="xs" align="center")
                  span {{ selectedCount(group) + '/' + group.items.length }}
                  Icon.admin-filter-arrow(name="arrowhead" size="sm" :class="{'is-toggled': expandedFilterGroups[group.i18nKey]}")
            .admin-filter-expanded(v-if="expandedFilterGroups[group.i18nKey]")
              .admin-filter-row(v-for="item in group.items" :key="item.pFlag" @click="controller.toggleFlag(item.pFlag)")
                .admin-filter-offset
                .admin-filter-checkbox-wrapper
                  Checkbox.admin-filter-checkbox(
                    :checked="isFlagSelected(item.pFlag)"
                    :aria-label="t(item.i18nKey)"
                    :stop-propagation="true"
                    @change="controller.toggleFlag(item.pFlag)"
                  )
                .admin-filter-label {{ t(item.i18nKey) }}

          SectionHeader(variant="muted" divider :title="t('AdminRecentActionsFilters.ByAdmin')")
          StateBlock(
            v-if="snapshot.isFiltersLoading"
            kind="loading"
            compact
            :message="t('Loading')"
            test-id="admin-recent-actions-admins-loading"
          )
          template(v-else-if="snapshot.admins.length")
            .admin-filter-row(data-testid="admin-recent-actions-all-admins" @click="controller.toggleAllAdmins()")
              .admin-filter-checkbox-wrapper
                Checkbox.admin-filter-checkbox(
                  :checked="isAllAdminsSelected()"
                  :aria-label="t('AdminRecentActionsFilters.ShowAllAdminActions')"
                  :stop-propagation="true"
                  @change="controller.toggleAllAdmins()"
                )
              .admin-filter-label
                span {{ t('AdminRecentActionsFilters.ShowAllAdminActions') }}
                .admin-recent-actions-filter-count {{ snapshot.draft.selectedAdmins.length + '/' + snapshot.admins.length }}
            .admin-filter-row(
              v-for="admin in snapshot.admins"
              :key="peerKey(admin)"
              :data-testid="'admin-recent-actions-admin-' + peerKey(admin)"
              @click="controller.toggleAdmin(admin)"
            )
              .admin-filter-offset
              .admin-filter-checkbox-wrapper
                Checkbox.admin-filter-checkbox(
                  :checked="isAdminSelected(admin)"
                  :aria-labelledby="'admin-recent-actions-admin-label-' + peerKey(admin)"
                  :stop-propagation="true"
                  @change="controller.toggleAdmin(admin)"
                )
              .admin-filter-label(:id="'admin-recent-actions-admin-label-' + peerKey(admin)")
                AdminRecentActionsPeer(
                  avatar
                  :middleware="props.tab.middleware"
                  :peer-id="admin"
                  :presentation="presentation"
                  :size="32"
                )
          SectionHeader(
            v-if="snapshot.adminCount > snapshot.admins.length"
            variant="muted"
            :title="t('AdminRecentActionsFilters.NotShowingAdmins', [String(snapshot.adminCount - snapshot.admins.length)])"
          )

        Stack.admin-filter-footer(direction="row" gap="sm" justify="end")
          Button(
            variant="secondary"
            size="sm"
            test-id="admin-recent-actions-reset"
            @click="onResetFilters"
          ) {{ t('AdminRecentActionsFilters.ResetFilters') }}
          Button(
            variant="primary"
            size="sm"
            test-id="admin-recent-actions-apply"
            @click="onApplyFilters"
          ) {{ t('Apply') }}
</template>

<style scoped>
.admin-recent-actions-header-actions {
  margin-inline-start: auto;
}

.admin-empty-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--ds-space-8);
}

.admin-empty-card {
  background-color: var(--surface-color);
  border: var(--ds-border-width-hairline) solid var(--ds-black-08);
  border-radius: var(--ds-radius-xl);
  max-width: var(--ds-size-280);
}

.admin-filter-overlay {
  position: absolute;
  z-index: 1;
  inset: 0;
}

.admin-filter-container {
  position: absolute;
  z-index: 2;
  pointer-events: none;
  --padding: var(--ds-space-3);
  --padding-bottom: var(--ds-space-16);
  padding: var(--padding);
  padding-bottom: var(--padding-bottom);
  top: 0;
  left: 0;
  right: 0;
  display: flex;
  flex-direction: column;
  max-height: 100%;
  --backdrop-color: var(--ds-black-15);
}

:global(.night) .admin-filter-container {
  --backdrop-color: var(--ds-black-35);
}

.admin-filter-backdrop-fill {
  z-index: -1;
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: calc(100% - var(--padding-bottom));
  background-color: var(--backdrop-color);
}

.admin-filter-backdrop-extension {
  z-index: -1;
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: var(--padding-bottom);
  background-image: linear-gradient(to bottom, var(--backdrop-color), transparent);
}

.admin-filter-card {
  overflow: hidden;
  background-color: var(--surface-color);
  border-radius: var(--ds-radius-lg);
  min-height: 0;
  padding: var(--ds-space-4) var(--ds-space-3);
  pointer-events: initial;
}

.admin-recent-actions-filter-scroll {
  overflow-y: auto;
  min-height: 0;
  flex: 1 1 auto;
}

.admin-filter-row {
  --padding: var(--ds-space-3);
  overflow: hidden;
  border-radius: var(--ds-radius-md);
  display: flex;
  align-items: center;
  cursor: pointer;
}

.admin-filter-checkbox-wrapper {
  position: relative;
  display: flex;
  padding: var(--padding);
}

.admin-filter-checkbox {
  margin: 0;
  display: inline-flex;
  pointer-events: none;
}

.admin-filter-checkbox-click-area {
  position: absolute;
  inset: 0;
}

.admin-filter-separator {
  height: var(--ds-em-1-5);
  width: var(--ds-space-px);
  margin-right: var(--padding);
  background-color: color-mix(in srgb, var(--secondary-text-color) var(--ds-pct-25), transparent);
}

.admin-filter-label {
  padding: var(--padding);
  padding-left: 0;
  flex: 1;
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
  justify-content: space-between;
}

.admin-filter-offset {
  padding-left: var(--ds-space-5);
}

.admin-recent-actions-filter-count {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
}

.admin-filter-arrow {
  transition: transform var(--ds-duration-slower) ease-in-out;
}

.admin-filter-arrow.is-toggled {
  transform: rotate(180deg);
}

.admin-filter-expanded {
  overflow: hidden;
}

.admin-filter-footer {
  padding-top: var(--ds-space-2);
}
</style>
