<script setup vapor>
import {nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';
import {createQuickSwitcherController, QUICK_SWITCHER_KINDS} from './quickSwitcherController';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, default: () => ({})}
});

const switcher = createQuickSwitcherController({
  managers: props.popupProps.managers || props.controller.managers,
  foldersSource: props.popupProps.foldersSource,
  myId: props.popupProps.myId,
  dialogs: props.popupProps.dialogs,
  actions: props.popupProps.actions,
  onSelectPeer: props.popupProps.onSelectPeer,
  onSelectFolder: props.popupProps.onSelectFolder,
  onRunAction: props.popupProps.onRunAction,
  onClose: () => props.controller.requestClose()
});

const snapshot = ref(switcher.getSnapshot());
const inputRef = ref(null);
const unsubscribe = switcher.subscribe((next) => {
  snapshot.value = next;
});

const searchIcon = getIconContent('search');

function iconFor(item) {
  return getIconContent(item?.icon || 'message');
}

function badgeFor(kind) {
  if(kind === QUICK_SWITCHER_KINDS.FOLDER) {
    return 'Folder';
  }
  if(kind === QUICK_SWITCHER_KINDS.ACTION) {
    return 'Action';
  }
  if(kind === QUICK_SWITCHER_KINDS.SAVED) {
    return 'Saved';
  }
  return '';
}

function onInput(event) {
  switcher.setQuery(event.currentTarget.value);
}

function onKeyDown(event) {
  switcher.handleKeyDown(event);
}

function onItemHover(index) {
  switcher.selectIndex(index);
}

function onItemClick(index) {
  switcher.confirmSelection(index);
}

onMounted(async() => {
  await nextTick();
  inputRef.value?.focus();
  void switcher.load();
});

onBeforeUnmount(() => {
  unsubscribe();
  switcher.dispose();
});
</script>

<template lang="pug">
div.quick-switcher-popup(data-testid="quick-switcher-popup")
  div.quick-switcher-container.popup-container(role="dialog" aria-modal="true" aria-label="Quick Switcher")
    .quick-switcher-header
      span.tgico.quick-switcher-search-icon(aria-hidden="true") {{ searchIcon }}
      input.quick-switcher-input(
        ref="inputRef"
        type="text"
        :value="snapshot.query"
        placeholder="Jump to chat, folder, or command…"
        aria-label="Jump to chat, folder, or command"
        autocomplete="off"
        spellcheck="false"
        data-testid="quick-switcher-input"
        @input="onInput"
        @keydown="onKeyDown"
      )
      kbd.quick-switcher-esc Esc

    .quick-switcher-list(role="listbox" data-testid="quick-switcher-list")
      .quick-switcher-empty(v-if="!snapshot.items.length" data-testid="quick-switcher-empty")
        span {{ snapshot.loading ? 'Loading chats…' : 'No matching chats, folders, or actions' }}
      button.quick-switcher-item(
        v-for="(item, index) in snapshot.items"
        :key="item.id"
        type="button"
        role="option"
        :aria-selected="index === snapshot.selectedIndex ? 'true' : 'false'"
        :class="{'is-selected': index === snapshot.selectedIndex}"
        :data-testid="'quick-switcher-item-' + index"
        @mouseenter="onItemHover(index)"
        @click="onItemClick(index)"
      )
        span.quick-switcher-item-icon
          span.tgico(aria-hidden="true") {{ iconFor(item) }}
        span.quick-switcher-item-body
          span.quick-switcher-item-title {{ item.title }}
          span.quick-switcher-item-subtitle(v-if="item.subtitle") {{ item.subtitle }}
        span.quick-switcher-item-right
          span.quick-switcher-badge(v-if="badgeFor(item.kind)") {{ badgeFor(item.kind) }}
          kbd.quick-switcher-kbd(v-if="item.shortcut") {{ item.shortcut }}

    .quick-switcher-footer
      span ↑↓ Navigate
      span ↵ Open
      span Esc Close
</template>

<style scoped>
.quick-switcher-popup {
  --popup-min-width: min(520px, 92vw);
  --popup-max-width: min(520px, 92vw);
}

.quick-switcher-container {
  padding: 0;
  overflow: hidden;
  border-radius: 14px;
  background: var(--surface-color);
  border: 1px solid var(--border-color);
  color: var(--primary-text-color);
  display: flex;
  flex-direction: column;
  max-height: min(520px, 80vh);
}

.quick-switcher-header {
  display: flex;
  align-items: center;
  gap: var(--spacing-2, 10px);
  padding: var(--spacing-3, 12px) var(--spacing-4, 16px);
  border-bottom: 1px solid var(--border-color);
}

.quick-switcher-search-icon {
  color: var(--secondary-text-color);
  font-size: 18px;
  flex-shrink: 0;
}

.quick-switcher-input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--primary-text-color);
  font-size: var(--type-body-size, 15px);
}

.quick-switcher-input::placeholder {
  color: var(--secondary-text-color);
}

.quick-switcher-esc,
.quick-switcher-kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 6px;
  border-radius: 6px;
  background: var(--light-secondary-text-color);
  color: var(--secondary-text-color);
  font-family: var(--font-monospace);
  font-size: var(--type-caption-size, 11px);
  line-height: 1.3;
  flex-shrink: 0;
}

.quick-switcher-list {
  flex: 1;
  overflow-y: auto;
  padding: var(--spacing-2, 6px);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.quick-switcher-empty {
  padding: var(--spacing-5, 28px) var(--spacing-4, 16px);
  text-align: center;
  color: var(--secondary-text-color);
  font-size: var(--type-body-size, 14px);
}

.quick-switcher-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: var(--spacing-3, 10px);
  padding: 8px 10px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--primary-text-color);
  text-align: start;
  cursor: pointer;
}

.quick-switcher-item.is-selected {
  background: var(--light-secondary-text-color);
}

.quick-switcher-item-icon {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: var(--light-secondary-text-color);
  color: var(--primary-color);
  font-size: 18px;
}

.quick-switcher-item.is-selected .quick-switcher-item-icon {
  background: var(--primary-color);
  color: var(--surface-color);
}

.quick-switcher-item-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.quick-switcher-item-title {
  font-size: var(--type-body-size, 14px);
  font-weight: var(--font-weight-bold, 500);
  color: var(--primary-text-color);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.quick-switcher-item-subtitle {
  font-size: var(--type-caption-size, 12px);
  color: var(--secondary-text-color);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.quick-switcher-item-right {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.quick-switcher-badge {
  font-size: var(--type-caption-size, 11px);
  color: var(--secondary-text-color);
  padding: 2px 6px;
  border-radius: 999px;
  border: 1px solid var(--border-color);
}

.quick-switcher-footer {
  display: flex;
  align-items: center;
  gap: var(--spacing-4, 16px);
  padding: 8px var(--spacing-4, 16px);
  border-top: 1px solid var(--border-color);
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size, 12px);
}
</style>
