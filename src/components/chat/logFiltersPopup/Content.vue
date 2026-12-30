<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter, createAdapterLifecycle} from '@/vue/adapters';
import {createAdminRecentActionsController} from '@components/vueTabs/adminRecentActionsModel';
import rootScope from '@lib/rootScope';
import Button from '@/vue/common/buttons/Button.vue';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';
import SearchInput from '@/vue/common/inputs/SearchInput.vue';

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
    SearchInput(
      :model-value="snapshot.draft.search"
      :placeholder="t('Search')"
      :aria-label="t('Search')"
      @update:model-value="controller.setSearch($event)"
    )
  .log-filters-popup-groups
    .log-filters-popup-title {{ t('AdminRecentActionsFilters.ByType') }}
    div(v-for="group in controller.getFilterGroups()" :key="group.i18nKey")
      Button.log-filters-popup-group(variant="subtle" full-width @click="expanded[group.i18nKey] = !expanded[group.i18nKey]")
        Checkbox(
          :checked="selectedCount(group) === group.items.length"
          :aria-label="t(group.i18nKey)"
          :stop-propagation="true"
          @change="controller.toggleFlagGroup(group)"
        )
        span {{ t(group.i18nKey) }}
        span.log-filters-popup-count {{ selectedCount(group) }}/{{ group.items.length }}
      .log-filters-popup-items(v-if="expanded[group.i18nKey]")
        Checkbox.log-filters-popup-item(
          v-for="item in group.items"
          :key="item.pFlag"
          :checked="!!snapshot.draft.selectedFlags[item.pFlag]"
          :label="t(item.i18nKey)"
          @change="controller.toggleFlag(item.pFlag)"
        )
    .log-filters-popup-title {{ t('AdminRecentActionsFilters.ByAdmin') }}
    .log-filters-popup-loading(v-if="snapshot.isFiltersLoading") {{ t('Loading') }}
    template(v-else)
      Checkbox.log-filters-popup-item(
        :checked="snapshot.draft.selectedAdmins.length === snapshot.admins.length"
        :label="t('AdminRecentActionsFilters.ShowAllAdminActions')"
        @change="controller.toggleAllAdmins()"
      )
      Checkbox.log-filters-popup-item(
        v-for="admin in snapshot.admins"
        :key="String(admin)"
        :checked="isAdminSelected(admin)"
        :label="String(admin)"
        @change="controller.toggleAdmin(admin)"
      )
  .log-filters-popup-footer
    Button(variant="ghost" @click="reset") {{ t('AdminRecentActionsFilters.ResetFilters') }}
    Button(variant="primary" @click="finish") {{ t('Apply') }}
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
  padding: 0;

  > .ds-button__label {
    display: flex;
    width: 100%;
    align-items: center;
    gap: var(--ds-space-2-5);
  }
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
