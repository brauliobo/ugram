<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import rootScope from '@lib/rootScope';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import StandardSearchInput from '@/vue/common/StandardSearchInput.vue';
import {getIconContent} from '@components/icon';
import PeerSelectorRow from '@components/vueTabs/PeerSelectorRow.vue';
import {createPeerSelectorController} from '@components/vueTabs/peerSelectorController';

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
const snapshot = shallowRef(controller.getSnapshot());
let unsubscribe;
const rootListeners = [];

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

defineExpose({controller, refresh: () => controller.refresh()});
i18n.subscribe(() => languageVersion.value++, lifecycle);
onMounted(() => {
  unsubscribe = controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  const eventSource = props.options.eventSource || rootScope;
  for(const event of ['chat_participant', 'contacts_update', 'dialogs_multiupdate']) {
    const listener = () => void controller.refresh();
    eventSource.addEventListener(event, listener);
    rootListeners.push([eventSource, event, listener]);
  }
  props.middleware.onClean(() => controller.destroy());
  void controller.loadMore();
});
onBeforeUnmount(() => {
  unsubscribe?.();
  rootListeners.forEach(([eventSource, event, listener]) => eventSource.removeEventListener(event, listener));
  rootListeners.length = 0;
  controller.destroy();
  lifecycle.dispose();
});
</script>

<template lang="pug">
.peer-selector(data-testid="peer-selector")
  .peer-selector-search
    StandardSearchInput(
      :model-value="snapshot.query"
      :aria-label="t(placeholder)"
      :placeholder="t(placeholder)"
      input-test-id="peer-selector-search"
      @update:model-value="controller.setQuery($event)"
    )
  .peer-selector-extras(v-if="extraItems.length")
    h3.peer-selector-extras-title(v-if="extraSectionKey") {{ t(extraSectionKey) }}
    button.peer-selector-extra(
      v-for="item in extraItems"
      :key="item.key"
      type="button"
      role="checkbox"
      :aria-checked="selected.has(item.key)"
      :data-testid="`peer-selector-extra-${item.key}`"
      @click="toggle(item.key)"
    )
      span.peer-selector-extra-icon.tgico(:class="`tgico-${item.icon}`") {{ getIconContent(item.icon) }}
      span.peer-selector-extra-copy
        span {{ t(item.text) }}
        small(v-if="item.statusLangKey") {{ t(item.statusLangKey) }}
      span.peer-selector-extra-check(aria-hidden="true")
        span.tgico.tgico-check(v-if="selected.has(item.key)") {{ getIconContent('check') }}
  .peer-selector-scroll(ref="scroller" tabindex="0" @scroll.passive="onScroll")
    template(v-for="(row, index) in snapshot.rows" :key="row.peerId")
      .peer-selector-section-header(
        v-if="getSectionHeaderKey(row, index)"
        :data-testid="`peer-selector-section-${row.section}`"
      ) {{ t(getSectionHeaderKey(row, index)) }}
      PeerSelectorRow(
        :actions="actions?.(row) || []"
        :badge="badge?.(row)"
        :checkbox-side="checkboxSide"
        :middleware="middleware"
        :managers="options.managers"
        :multi-select="multiSelect"
        :peers-adapter="peersAdapter"
        :row="row"
        :selected="selected.has(row.peerId)"
        :subtitle="subtitle?.(row)"
        @action="(key, selectedRow) => emit('action', key, selectedRow)"
        @activate="emit('activate', row)"
        @toggle="toggle"
      )
    .peer-selector-state(v-if="snapshot.loading" role="status" data-testid="peer-selector-loading") {{ t('Loading') }}
    .peer-selector-state(v-else-if="snapshot.error" role="alert" data-testid="peer-selector-error")
      span {{ t('Error') }}
      button(type="button" @click="retry") {{ t('Retry') }}
    .peer-selector-state(v-else-if="snapshot.isEnd && !snapshot.rows.length" data-testid="peer-selector-empty") {{ t(emptyKey) }}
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
  align-items: center;
  background: var(--input-background-color);
  border-radius: var(--ds-radius-2xl);
  display: flex;
  flex: 0 0 auto;
  margin: var(--ds-space-2) var(--ds-space-4);
  padding-inline: var(--ds-space-3-5);
}

.peer-selector-search input {
  background: transparent;
  border: 0;
  color: var(--primary-text-color);
  min-width: 0;
  outline: 0;
  padding: var(--ds-space-2-5);
  width: 100%;
}

.peer-selector-extras {
  display: grid;
}

.peer-selector-extras-title {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
  margin: var(--ds-space-3) var(--ds-space-5) var(--ds-space-1);
}

.peer-selector-extra {
  align-items: center;
  background: transparent;
  border: 0;
  color: var(--primary-text-color);
  display: flex;
  min-height: var(--ds-space-13);
  padding-inline: var(--ds-space-5);
  text-align: start;
}

.peer-selector-extra-icon {
  color: var(--primary-color);
  font-size: var(--ds-text-3xl);
  margin-inline-end: var(--ds-space-4-5);
}

.peer-selector-extra-copy {
  display: grid;
  gap: var(--ds-space-0-5);
}

.peer-selector-extra-copy small {
  color: var(--secondary-text-color);
}

.peer-selector-extra-check {
  border: var(--ds-border-secondary);
  border-radius: var(--ds-radius-round);
  display: grid;
  height: var(--ds-space-5-5);
  margin-inline-start: auto;
  place-items: center;
  width: var(--ds-space-5-5);
}

.peer-selector-extra[aria-checked="true"] .peer-selector-extra-check {
  background: var(--primary-color);
  border-color: var(--primary-color);
  color: var(--ds-color-white);
}

.peer-selector-scroll {
  flex: 1 1 0;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-block-end: var(--ds-space-16);
}

.peer-selector-section-header {
  color: var(--primary-color);
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-semibold);
  padding: var(--ds-space-3) var(--ds-space-4) var(--ds-space-1-5);
}

.peer-selector-section-header:not(:first-child) {
  border-block-start: var(--ds-border-divider);
  margin-block-start: var(--ds-space-2);
  padding-block-start: var(--ds-space-3-5);
}

.peer-selector-state {
  color: var(--secondary-text-color);
  padding: var(--ds-space-7) var(--ds-space-5);
  text-align: center;
}

@media (max-width: bp.$mobile-max) {
  .peer-selector-search {
    margin-inline: var(--ds-space-2-5);
  }
}
</style>
