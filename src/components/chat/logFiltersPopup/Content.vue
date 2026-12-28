<script setup vapor>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter, createAdapterLifecycle} from '@/vue/adapters';
import {createAdminRecentActionsController} from '@components/vueTabs/adminRecentActionsModel';
import rootScope from '@lib/rootScope';

const props = defineProps({
  channelId: {type: [String, Number], required: true},
  isBroadcast: {type: Boolean, default: false},
  committedFilters: {type: Object, required: false},
  managers: {type: Object, required: false},
  onFinish: {type: Function, required: true}
});
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const snapshot = ref({
  draft: {search: '', selectedFlags: {}, selectedAdmins: []},
  admins: [],
  adminCount: 0,
  isFiltersLoading: true
});
const expanded = ref({});
const controller = createAdminRecentActionsController({
  payload: {channelId: props.channelId, isBroadcast: props.isBroadcast},
  managers: props.managers || rootScope.managers
});
let unsubscribe;

function t(key, args) {
  return i18n.t(key, args);
}

function selectedCount(group) {
  return group.items.filter((item) => snapshot.value.draft.selectedFlags[item.pFlag]).length;
}

function isAdminSelected(peerId) {
  return snapshot.value.draft.selectedAdmins.some((selected) => String(selected) === String(peerId));
}

function finish() {
  props.onFinish({committedFilters: controller.commitFilters()});
}

function reset() {
  controller.resetFilters();
  props.onFinish({committedFilters: undefined});
}

onMounted(() => {
  unsubscribe = controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  controller.setCommittedFilters(props.committedFilters);
  i18n.subscribe(() => {}, lifecycle);
  void controller.openFilters();
});

onBeforeUnmount(() => {
  unsubscribe?.();
  controller.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
.log-filters-popup-content
  form.log-filters-popup-search(@submit.prevent="finish")
    input.input-field-input(
      type="search"
      :value="snapshot.draft.search"
      :placeholder="t('Search')"
      :aria-label="t('Search')"
      @input="controller.setSearch($event.target.value)"
    )
  .log-filters-popup-groups
    .log-filters-popup-title {{ t('AdminRecentActionsFilters.ByType') }}
    div(v-for="group in controller.getFilterGroups()" :key="group.i18nKey")
      button.log-filters-popup-group(type="button" @click="expanded[group.i18nKey] = !expanded[group.i18nKey]")
        input(type="checkbox" :checked="selectedCount(group) === group.items.length" :aria-label="t(group.i18nKey)" @click.stop @change.stop="controller.toggleFlagGroup(group)")
        span {{ t(group.i18nKey) }}
        span.log-filters-popup-count {{ selectedCount(group) }}/{{ group.items.length }}
      .log-filters-popup-items(v-if="expanded[group.i18nKey]")
        label.log-filters-popup-item(v-for="item in group.items" :key="item.pFlag")
          input(type="checkbox" :checked="snapshot.draft.selectedFlags[item.pFlag]" @change="controller.toggleFlag(item.pFlag)")
          span {{ t(item.i18nKey) }}
    .log-filters-popup-title {{ t('AdminRecentActionsFilters.ByAdmin') }}
    .log-filters-popup-loading(v-if="snapshot.isFiltersLoading") {{ t('Loading') }}
    template(v-else)
      label.log-filters-popup-item
        input(type="checkbox" :checked="snapshot.draft.selectedAdmins.length === snapshot.admins.length" @change="controller.toggleAllAdmins()")
        span {{ t('AdminRecentActionsFilters.ShowAllAdminActions') }}
      label.log-filters-popup-item(v-for="admin in snapshot.admins" :key="String(admin)")
        input(:checked="isAdminSelected(admin)" type="checkbox" @change="controller.toggleAdmin(admin)")
        span {{ String(admin) }}
  .log-filters-popup-footer
    button.btn-primary(type="button" @click="reset") {{ t('AdminRecentActionsFilters.ResetFilters') }}
    button.btn-primary(type="button" @click="finish") {{ t('Apply') }}
</template>

<style lang="scss">
.log-filters-popup-content {
  display: flex;
  flex-direction: column;
  min-width: var(--ds-size-320);
  max-height: var(--ds-size-600);
  min-height: 0;
}

.log-filters-popup-search {
  padding: var(--ds-space-3) var(--ds-space-4);
}

.log-filters-popup-groups {
  overflow: auto;
  padding: 0 var(--ds-space-4) var(--ds-space-3);
}

.log-filters-popup-title {
  padding: var(--ds-space-3) 0 var(--ds-space-1-5);
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size);
  text-transform: uppercase;
}

.log-filters-popup-group,
.log-filters-popup-item {
  display: flex;
  width: 100%;
  min-height: var(--ds-space-10);
  align-items: center;
  gap: var(--ds-space-2-5);
  border: 0;
  color: var(--primary-text-color);
  background: transparent;
  text-align: start;
}

.log-filters-popup-group {
  cursor: pointer;
}

.log-filters-popup-group input,
.log-filters-popup-item input {
  width: var(--ds-space-4-5);
  height: var(--ds-space-4-5);
  accent-color: var(--primary-color);
}

.log-filters-popup-count {
  margin-inline-start: auto;
  color: var(--secondary-text-color);
}

.log-filters-popup-items {
  padding-inline-start: var(--ds-space-6);
}

.log-filters-popup-footer {
  display: flex;
  gap: var(--ds-space-2);
  justify-content: flex-end;
  padding: var(--ds-space-3) var(--ds-space-4) var(--ds-space-4);
}
</style>
