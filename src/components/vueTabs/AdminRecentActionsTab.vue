<script setup vapor>import {computed, onBeforeUnmount, onMounted, reactive, ref} from 'vue';
import {getIconContent} from '@components/icon';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import StandardSearchInput from '@/vue/common/StandardSearchInput.vue';
import AdminRecentActionsLogEntry from '@components/vueTabs/AdminRecentActionsLogEntry.vue';
import AdminRecentActionsPeer from '@components/vueTabs/AdminRecentActionsPeer.vue';
import {createAdminRecentActionsController} from '@components/vueTabs/adminRecentActionsModel';
import {createAdminRecentActionsNavigation, createAdminRecentActionsPresentation} from '@components/vueTabs/adminRecentActionsPresentation';
import styles from '@components/sidebarRight/tabs/adminRecentActions/styles.module.scss';
import filterStyles from '@components/sidebarRight/tabs/adminRecentActions/filters/styles.module.scss';
import filterGroupStyles from '@components/sidebarRight/tabs/adminRecentActions/filters/expandableFilterGroup.module.scss';
import emptyStyles from '@components/sidebarRight/tabs/adminRecentActions/noActionsPlaceholder.module.scss';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    navigation: {type: Object, required: true},
    presentation: {type: Object, required: false},
    managers: {type: Object, required: false}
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
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers = props.managers || {
    appChatsManager: managerAccess.get('appChatsManager'),
    appProfileManager: managerAccess.get('appProfileManager')
};
const controller = createAdminRecentActionsController({
    payload: props.payload,
    managers
});
const ownsPresentation = !props.presentation;
const presentation = props.presentation || createAdminRecentActionsPresentation();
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
    if(snapshot.value.filtersOpen)
        controller.closeFilters();
    else
        void controller.openFilters();
}
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => {
    props.tab.container.classList.add('admin-recent-actions-container');
    props.tab.scrollable.container.addEventListener('scroll', onScroll, {passive: true});
    void managers.appChatsManager.isForum(props.payload.channelId).then((value) => {
        isForum.value = value;
    });
    unsubscribe = controller.subscribe((nextSnapshot) => {
        snapshot.value = nextSnapshot;
    });
    void controller.load().catch((error) => console.error('admin recent actions load error', error));
});
onBeforeUnmount(() => {
    props.tab.scrollable.container.removeEventListener('scroll', onScroll);
    unsubscribe === null || unsubscribe === void 0 ? void 0 : unsubscribe();
    controller.dispose();
    if(ownsPresentation) presentation.dispose();
    props.tab.container.classList.remove('admin-recent-actions-container');
    lifecycle.dispose();
});
</script>

<template lang="pug">
Teleport(:to="props.tab.header")
  .admin-recent-actions-header-actions(role="toolbar" :aria-label="t('RecentActions')")
    button.btn-icon(
      v-if="snapshot.logs.length"
      type="button"
      data-testid="admin-recent-actions-expand-all"
      :aria-label="t('RecentActions')"
      :aria-pressed="snapshot.areAllExpanded"
      @click="onToggleAll"
    )
      span.tgico.tgico-plus {{ getIconContent('plus') }}
    button.btn-icon(
      v-if="snapshot.logs.length || snapshot.committedFilters"
      type="button"
      data-testid="admin-recent-actions-filter"
      :aria-label="t('Search')"
      :aria-expanded="snapshot.filtersOpen"
      @click="toggleFilters"
    )
      span.tgico.tgico-filter {{ getIconContent('filter') }}
    button.btn-icon(
      type="button"
      data-testid="admin-recent-actions-view-chat"
      :aria-label="t('ViewInChat')"
      @click="navigation.viewChat(payload)"
    )
      span.tgico.tgico-message {{ getIconContent('message') }}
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
        :middleware="props.tab.middleware"
        :navigation="navigation"
        :presentation="presentation"
        @toggle="onToggleLog(item.log)"
      )

  div(v-if="snapshot.filtersOpen" :class="filterStyles.Overlay" data-testid="admin-recent-actions-filter-overlay" @click.self="controller.closeFilters()")
    div(:class="filterStyles.Container")
      div(:class="filterStyles.ContainerBackdrop")
        div(:class="filterStyles.ContainerBackdropFill")
        div(:class="filterStyles.ContainerBackdropExtension")
      div(:class="filterStyles.Card" data-testid="admin-recent-actions-filters")
        form(:class="filterStyles.Search" @submit.prevent="onApplyFilters")
          StandardSearchInput(
            :model-value="snapshot.draft.search"
            :placeholder="t('Search')"
            :aria-label="t('Search')"
            input-test-id="admin-recent-actions-search"
            @update:model-value="onSearchInput"
          )
        .admin-recent-actions-filter-scroll(:class="filterStyles.Scrollable")
          div(:class="filterStyles.SectionTitle") {{ t('AdminRecentActionsFilters.ByType') }}
          div(v-for="group in filterGroups" :key="group.i18nKey")
            div(:class="filterGroupStyles.Row" @click="onFilterGroupToggle(group.i18nKey)")
              div(:class="filterGroupStyles.RowCheckboxWrapper")
                input(
                  :class="filterGroupStyles.RowCheckbox"
                  type="checkbox"
                  :checked="selectedCount(group) === group.items.length"
                  :aria-label="t(group.i18nKey)"
                  @click.stop
                  @change.stop="controller.toggleFlagGroup(group)"
                )
                div(:class="filterGroupStyles.RowCheckboxClickArea" @click.stop="controller.toggleFlagGroup(group)")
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
                  input(
                    :class="filterGroupStyles.RowCheckbox"
                    type="checkbox"
                    :checked="isFlagSelected(item.pFlag)"
                    :aria-label="t(item.i18nKey)"
                    @click.stop
                    @change.stop="controller.toggleFlag(item.pFlag)"
                  )
                div(:class="filterGroupStyles.RowLabel") {{ t(item.i18nKey) }}

          div(:class="filterStyles.SectionTitle") {{ t('AdminRecentActionsFilters.ByAdmin') }}
          div(v-if="snapshot.isFiltersLoading" data-testid="admin-recent-actions-admins-loading") {{ t('Loading') }}
          template(v-else-if="snapshot.admins.length")
            div(:class="filterGroupStyles.Row" data-testid="admin-recent-actions-all-admins" @click="controller.toggleAllAdmins()")
              div(:class="filterGroupStyles.RowCheckboxWrapper")
                input(
                  :class="filterGroupStyles.RowCheckbox"
                  type="checkbox"
                  :checked="isAllAdminsSelected()"
                  :aria-label="t('AdminRecentActionsFilters.ShowAllAdminActions')"
                  @click.stop
                  @change.stop="controller.toggleAllAdmins()"
                )
              div(:class="filterGroupStyles.RowLabel")
                span {{ t('AdminRecentActionsFilters.ShowAllAdminActions') }}
                .admin-recent-actions-filter-count(:class="filterGroupStyles.Count") {{ snapshot.draft.selectedAdmins.length + '/' + snapshot.admins.length }}
            div(v-for="admin in snapshot.admins" :key="peerKey(admin)" :class="filterGroupStyles.Row" :data-testid="'admin-recent-actions-admin-' + peerKey(admin)" @click="controller.toggleAdmin(admin)")
              div(:class="filterGroupStyles.RowOffset")
              div(:class="filterGroupStyles.RowCheckboxWrapper")
                input(
                  :class="filterGroupStyles.RowCheckbox"
                  type="checkbox"
                  :checked="isAdminSelected(admin)"
                  :aria-labelledby="'admin-recent-actions-admin-label-' + peerKey(admin)"
                  @click.stop
                  @change.stop="controller.toggleAdmin(admin)"
                )
              div(:id="'admin-recent-actions-admin-label-' + peerKey(admin)" :class="filterGroupStyles.RowLabel")
                AdminRecentActionsPeer(
                  avatar
                  :middleware="props.tab.middleware"
                  :peer-id="admin"
                  :presentation="presentation"
                  :size="32"
                )
          div(v-if="snapshot.adminCount > snapshot.admins.length" :class="filterStyles.SectionTitle") {{ t('AdminRecentActionsFilters.NotShowingAdmins', [String(snapshot.adminCount - snapshot.admins.length)]) }}

        div(:class="filterStyles.Footer")
          button(:class="['btn-primary', filterStyles.Button]" type="button" data-testid="admin-recent-actions-reset" @click="onResetFilters") {{ t('AdminRecentActionsFilters.ResetFilters') }}
          button(:class="['btn-primary', filterStyles.Button]" type="button" data-testid="admin-recent-actions-apply" @click="onApplyFilters") {{ t('Apply') }}
</template>

<style scoped>
.admin-recent-actions-header-actions {
  display: flex;
  margin-inline-start: auto;
  align-items: center;
}
</style>
