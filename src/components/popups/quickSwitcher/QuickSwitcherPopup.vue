<script setup>
import {nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import Icon from '@/vue/common/display/Icon.vue';
import Row from '@/vue/common/layout/Row.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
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
      Icon(name="search" size="md" muted)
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
      StateBlock(
        v-if="!snapshot.items.length && snapshot.loading"
        kind="loading"
        test-id="quick-switcher-empty"
        message="Loading chats…"
      )
      StateBlock(
        v-else-if="!snapshot.items.length"
        kind="empty"
        test-id="quick-switcher-empty"
        message="No matching chats, folders, or actions"
      )
      Row.quick-switcher-item(
        v-for="(item, index) in snapshot.items"
        :key="item.id"
        clickable
        compact
        single-line
        role="option"
        :selected="index === snapshot.selectedIndex"
        :aria-selected="index === snapshot.selectedIndex ? 'true' : 'false'"
        :title="item.title"
        :subtitle="item.subtitle || ''"
        :test-id="'quick-switcher-item-' + index"
        @mouseenter="onItemHover(index)"
        @click="onItemClick(index)"
      )
        template(#leading="")
          span.quick-switcher-item-icon(:class="{'is-selected': index === snapshot.selectedIndex}")
            Icon(:name="item?.icon || 'message'" size="md")
        template(#trailing="")
          span.quick-switcher-badge(v-if="badgeFor(item.kind)") {{ badgeFor(item.kind) }}
          kbd.quick-switcher-kbd(v-if="item.shortcut") {{ item.shortcut }}

    .quick-switcher-footer
      span ↑↓ Navigate
      span ↵ Open
      span Esc Close
</template>

<style scoped>
.quick-switcher-popup {
  --popup-min-width: min(var(--ds-size-520), 92vw);
  --popup-max-width: min(var(--ds-size-520), 92vw);
}

.quick-switcher-container {
  width: min(var(--ds-size-520), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  box-sizing: border-box;
  padding: var(--ds-space-0);
  overflow: hidden;
  border-radius: var(--ds-radius-xl);
  background: var(--ds-surface-elevated);
  border: var(--ds-space-px) solid var(--ds-border-default);
  color: var(--ds-text-primary);
  display: flex;
  flex-direction: column;
  max-height: min(var(--ds-size-520), 80vh);
}

.quick-switcher-header {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2-5);
  padding: var(--ds-space-3) var(--ds-space-4);
  border-bottom: var(--ds-space-px) solid var(--ds-border-default);
}

.quick-switcher-input {
  flex: 1;
  min-width: var(--ds-space-0);
  border: var(--ds-space-0);
  outline: 0;
  background: transparent;
  color: var(--ds-text-primary);
  font-size: var(--ds-text-md);
}

.quick-switcher-input::placeholder {
  color: var(--ds-text-secondary);
}

.quick-switcher-esc,
.quick-switcher-kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: var(--ds-space-0-5) var(--ds-space-1-5);
  border-radius: var(--ds-radius-sm);
  background: var(--ds-surface-hover);
  color: var(--ds-text-secondary);
  font-family: var(--ds-font-mono);
  font-size: var(--ds-text-2xs);
  line-height: var(--ds-leading-tight);
  flex-shrink: 0;
}

.quick-switcher-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: var(--ds-space-1-5);
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-0-5);
}

.quick-switcher-item-icon {
  width: var(--ds-control-xl);
  height: var(--ds-control-xl);
  border-radius: var(--ds-radius-md);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: var(--ds-surface-hover);
  color: var(--ds-accent-telegram);
}

.quick-switcher-item-icon.is-selected {
  background: var(--ds-accent-telegram);
  color: var(--ds-on-accent);
}

.quick-switcher-badge {
  font-size: var(--ds-text-2xs);
  color: var(--ds-text-secondary);
  padding: var(--ds-space-0-5) var(--ds-space-1-5);
  border-radius: var(--ds-radius-pill);
  border: var(--ds-space-px) solid var(--ds-border-default);
}

.quick-switcher-footer {
  display: flex;
  align-items: center;
  gap: var(--ds-space-4);
  padding: var(--ds-space-2) var(--ds-space-4);
  border-top: var(--ds-space-px) solid var(--ds-border-default);
  color: var(--ds-text-secondary);
  font-size: var(--ds-text-xs);
}
</style>
