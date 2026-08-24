<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, reactive, ref, watch} from 'vue';
import type {FormatterArguments, LangPackKey} from '@lib/langPack';
import type {AdminLog} from '@appManagers/appChatsManager';
import ButtonIcon from '@components/buttonIcon';
import {getIconContent} from '@components/icon';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import AdminRecentActionsLogEntry from '@components/vueTabs/AdminRecentActionsLogEntry.vue';
import type {
  AdminRecentActionsBridge,
  AdminRecentActionsRenderedEntry
} from '@components/vueTabs/adminRecentActionsBridge';
import {
  createAdminRecentActionsController,
  type AdminRecentActionsController,
  type AdminRecentActionsManagers,
  type AdminRecentActionsPayload,
  type AdminRecentActionsSnapshot,
  type AdminRecentActionsTabBridge
} from '@components/vueTabs/adminRecentActionsModel';
import styles from '@components/sidebarRight/tabs/adminRecentActions/styles.module.scss';
import filterStyles from '@components/sidebarRight/tabs/adminRecentActions/filters/styles.module.scss';
import filterGroupStyles from '@components/sidebarRight/tabs/adminRecentActions/filters/expandableFilterGroup.module.scss';
import emptyStyles from '@components/sidebarRight/tabs/adminRecentActions/noActionsPlaceholder.module.scss';

const props = defineProps<{
  tab: AdminRecentActionsTabBridge,
  payload: AdminRecentActionsPayload,
  bridge: AdminRecentActionsBridge,
  managers?: AdminRecentActionsManagers
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const isForum = ref(false);
const snapshot = ref<AdminRecentActionsSnapshot>({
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
const adminTitles = reactive<Record<string, string>>({});
const expandedFilterGroups = reactive<Record<string, boolean>>({});
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers: AdminRecentActionsManagers = props.managers || {
  appChatsManager: managerAccess!.get('appChatsManager'),
  appProfileManager: managerAccess!.get('appProfileManager')
};
const controller: AdminRecentActionsController = createAdminRecentActionsController({
  payload: props.payload,
  managers
});
const filterGroups = controller.getFilterGroups();

let unsubscribe: (() => void) | undefined;
let expandButton: HTMLButtonElement | undefined;
let filterButton: HTMLButtonElement | undefined;
let chatButton: HTMLButtonElement | undefined;

function t(key: LangPackKey, args?: FormatterArguments) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function peerKey(peerId: PeerId) {
  return String(peerId);
}

function isFlagSelected(flag: string) {
  return !!snapshot.value.draft.selectedFlags[flag];
}

function selectedCount(group: {items: {pFlag: string}[]}) {
  return group.items.filter((item) => isFlagSelected(item.pFlag)).length;
}

function isAdminSelected(peerId: PeerId) {
  return snapshot.value.draft.selectedAdmins.some((selected) => peerKey(selected) === peerKey(peerId));
}

function isAllAdminsSelected() {
  return snapshot.value.admins.length > 0 &&
    snapshot.value.draft.selectedAdmins.length === snapshot.value.admins.length &&
    snapshot.value.admins.every((peerId) => isAdminSelected(peerId));
}

function adminTitle(peerId: PeerId) {
  return adminTitles[peerKey(peerId)] || String(peerId);
}

function syncAdminTitles() {
  const currentKeys = new Set(snapshot.value.admins.map(peerKey));
  Object.keys(adminTitles).forEach((key) => {
    if(!currentKeys.has(key)) delete adminTitles[key];
  });

  snapshot.value.admins.forEach((peerId) => {
    const key = peerKey(peerId);
    void Promise.resolve(props.bridge.getPeerTitle(peerId)).then((title) => {
      if(currentKeys.has(key)) adminTitles[key] = title;
    });
  });
}

const renderedEntries = computed(() => snapshot.value.logs.map((log) => {
  const entry = props.bridge.resolveEntry({
    channelId: props.payload.channelId,
    event: log,
    isBroadcast: props.payload.isBroadcast,
    isForum: isForum.value
  });

  return entry ? {log, entry} : undefined;
}).filter(Boolean) as unknown as {log: AdminLog, entry: AdminRecentActionsRenderedEntry}[]);

function isLogExpanded(log: AdminLog) {
  return controller.isLogExpanded(log);
}

function onToggleLog(log: AdminLog) {
  controller.toggleLog(log);
}

function onToggleAll() {
  controller.toggleAll();
}

function onFilterGroupToggle(key: string) {
  expandedFilterGroups[key] = !expandedFilterGroups[key];
}

function onSearchInput(event: Event) {
  controller.setSearch((event.target as HTMLInputElement).value);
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

function updateHeader() {
  if(!expandButton || !filterButton || !chatButton) return;

  expandButton.classList.toggle('hide', !snapshot.value.logs.length);
  filterButton.classList.toggle('hide', !snapshot.value.logs.length && !snapshot.value.committedFilters);
  expandButton.setAttribute('aria-label', t('RecentActions'));
  filterButton.setAttribute('aria-label', t('RecentActions'));
  chatButton.setAttribute('aria-label', t('RecentActions'));
}

function createHeaderButton(icon: Icon, testId: string, onClick: () => void) {
  const button = ButtonIcon(icon, {noRipple: true});
  button.type = 'button';
  button.dataset.testid = testId;
  button.tabIndex = -1;
  button.addEventListener('click', onClick);
  props.tab.header.append(button);
  return button;
}

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

watch(() => snapshot.value.admins.map(peerKey).join(','), syncAdminTitles, {immediate: true});
watch(
  () => [snapshot.value.logs.length, snapshot.value.committedFilters, snapshot.value.areAllExpanded, languageVersion.value],
  updateHeader,
  {deep: true}
);

onMounted(() => {
  props.tab.container.classList.add('admin-recent-actions-container');
  props.tab.scrollable.container.addEventListener('scroll', onScroll, {passive: true});
  expandButton = createHeaderButton('plus', 'admin-recent-actions-expand-all', onToggleAll);
  filterButton = createHeaderButton('filter', 'admin-recent-actions-filter', () => {
    if(snapshot.value.filtersOpen) controller.closeFilters();
    else void controller.openFilters();
  });
  chatButton = createHeaderButton('message', 'admin-recent-actions-view-chat', () => {
    void props.bridge.onViewChat(props.payload);
  });
  updateHeader();
  void Promise.resolve(props.bridge.isForum(props.payload.channelId)).then((value) => {
    isForum.value = value;
  });
  unsubscribe = controller.subscribe((nextSnapshot) => {
    snapshot.value = nextSnapshot;
  });
  void controller.load().catch((error) => console.error('admin recent actions load error', error));
});

onBeforeUnmount(() => {
  props.tab.scrollable.container.removeEventListener('scroll', onScroll);
  expandButton?.removeEventListener('click', onToggleAll);
  filterButton?.remove();
  chatButton?.remove();
  expandButton?.remove();
  unsubscribe?.();
  controller.dispose();
  props.tab.container.classList.remove('admin-recent-actions-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.admin-recent-actions-tab(
  data-testid="admin-recent-actions-tab"
  :data-ready="snapshot.isReady ? 'true' : 'false'"
  :aria-busy="snapshot.isLoading ? 'true' : 'false'"
)
  .admin-recent-actions-list(:class="styles.Content" data-testid="admin-recent-actions-list")
    div(v-if="snapshot.isReady && !snapshot.logs.length" :class="emptyStyles.Overlay" data-testid="admin-recent-actions-empty")
      div(:class="emptyStyles.Container")
        span.tgico(:class="emptyStyles.Icon") {{ getIconContent('clipboard') }}
        div(:class="emptyStyles.Title") {{ t(snapshot.committedFilters ? 'AdminRecentActionsPlaceholder.WithFilterTitle' : 'AdminRecentActionsPlaceholder.Title') }}
        div(:class="emptyStyles.Description") {{ t(snapshot.committedFilters ? 'AdminRecentActionsPlaceholder.WithFilterDescription' : 'AdminRecentActionsPlaceholder.Description') }}

    template(v-for="item in renderedEntries" :key="String(item.log.id)")
      AdminRecentActionsLogEntry(
        :channel-id="payload.channelId"
        :log="item.log"
        :entry="item.entry"
        :expanded="isLogExpanded(item.log)"
        :bridge="bridge"
        @toggle="onToggleLog(item.log)"
      )

  div(v-if="snapshot.filtersOpen" :class="filterStyles.Overlay" data-testid="admin-recent-actions-filter-overlay" @click.self="controller.closeFilters()")
    div(:class="filterStyles.Container")
      div(:class="filterStyles.ContainerBackdrop")
        div(:class="filterStyles.ContainerBackdropFill")
        div(:class="filterStyles.ContainerBackdropExtension")
      div(:class="filterStyles.Card" data-testid="admin-recent-actions-filters")
        form(:class="filterStyles.Search" @submit.prevent="onApplyFilters")
          input.input-field-input(
            type="search"
            :value="snapshot.draft.search"
            :placeholder="t('Search')"
            :aria-label="t('Search')"
            data-testid="admin-recent-actions-search"
            @input="onSearchInput"
          )
        .admin-recent-actions-filter-scroll(:class="filterStyles.Scrollable")
          div(:class="filterStyles.SectionTitle") {{ t('AdminRecentActionsFilters.ByType') }}
          div(v-for="group in filterGroups" :key="group.i18nKey")
            div(:class="filterGroupStyles.Row" @click="onFilterGroupToggle(group.i18nKey)")
              div(:class="filterGroupStyles.RowCheckboxWrapper" @click.stop="controller.toggleFlagGroup(group)")
                input(:class="filterGroupStyles.RowCheckbox" type="checkbox" :checked="selectedCount(group) === group.items.length" :aria-label="t(group.i18nKey)")
                div(:class="filterGroupStyles.RowCheckboxClickArea")
              div(:class="filterGroupStyles.RowSeparator")
              div(:class="filterGroupStyles.RowLabel")
                span {{ t(group.i18nKey) }}
                .admin-recent-actions-filter-count(:class="filterGroupStyles.Count")
                  span {{ selectedCount(group) + '/' + group.items.length }}
                  span.tgico(:class="[filterGroupStyles.CountArrow, expandedFilterGroups[group.i18nKey] ? filterGroupStyles.toggled : '']") {{ getIconContent('arrowhead') }}
            div(v-if="expandedFilterGroups[group.i18nKey]" :class="filterGroupStyles.ExpandedItems")
              div(v-for="item in group.items" :key="item.pFlag" :class="filterGroupStyles.Row" @click="controller.toggleFlag(item.pFlag)")
                div(:class="filterGroupStyles.RowOffset")
                div(:class="filterGroupStyles.RowCheckboxWrapper")
                  input(:class="filterGroupStyles.RowCheckbox" type="checkbox" :checked="isFlagSelected(item.pFlag)" :aria-label="t(item.i18nKey)")
                div(:class="filterGroupStyles.RowLabel") {{ t(item.i18nKey) }}

          div(:class="filterStyles.SectionTitle") {{ t('AdminRecentActionsFilters.ByAdmin') }}
          div(v-if="snapshot.isFiltersLoading" data-testid="admin-recent-actions-admins-loading") {{ t('Loading') }}
          template(v-else-if="snapshot.admins.length")
            div(:class="filterGroupStyles.Row" data-testid="admin-recent-actions-all-admins" @click="controller.toggleAllAdmins()")
              div(:class="filterGroupStyles.RowCheckboxWrapper")
                input(:class="filterGroupStyles.RowCheckbox" type="checkbox" :checked="isAllAdminsSelected()" :aria-label="t('AdminRecentActionsFilters.ShowAllAdminActions')")
              div(:class="filterGroupStyles.RowLabel")
                span {{ t('AdminRecentActionsFilters.ShowAllAdminActions') }}
                .admin-recent-actions-filter-count(:class="filterGroupStyles.Count") {{ snapshot.draft.selectedAdmins.length + '/' + snapshot.admins.length }}
            div(v-for="admin in snapshot.admins" :key="peerKey(admin)" :class="filterGroupStyles.Row" :data-testid="'admin-recent-actions-admin-' + peerKey(admin)" @click="controller.toggleAdmin(admin)")
              div(:class="filterGroupStyles.RowOffset")
              div(:class="filterGroupStyles.RowCheckboxWrapper")
                input(:class="filterGroupStyles.RowCheckbox" type="checkbox" :checked="isAdminSelected(admin)" :aria-label="adminTitle(admin)")
              div(:class="filterGroupStyles.RowLabel") {{ adminTitle(admin) }}
          div(v-if="snapshot.adminCount > snapshot.admins.length" :class="filterStyles.SectionTitle") {{ t('AdminRecentActionsFilters.NotShowingAdmins', [String(snapshot.adminCount - snapshot.admins.length)]) }}

        div(:class="filterStyles.Footer")
          button(:class="['btn-primary', filterStyles.Button]" type="button" data-testid="admin-recent-actions-reset" @click="onResetFilters") {{ t('AdminRecentActionsFilters.ResetFilters') }}
          button(:class="['btn-primary', filterStyles.Button]" type="button" data-testid="admin-recent-actions-apply" @click="onApplyFilters") {{ t('Apply') }}
</template>
