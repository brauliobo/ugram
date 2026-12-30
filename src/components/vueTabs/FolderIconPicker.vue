<script setup>
import {computed, nextTick, onBeforeUnmount, ref, watch} from 'vue';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import {
  FOLDER_EMOTICON_PRESETS,
  getEmoticonIconName,
  normalizeFolderEmoticon
} from '@components/sidebarLeft/foldersSidebarContent/utils';

const props = defineProps({
  modelValue: {type: String, default: ''},
  fallbackIcon: {type: String, default: 'folder'},
  disabled: {type: Boolean, default: false},
  label: {type: String, default: 'Folder Icon'}
});

const emit = defineEmits(['update:modelValue']);

const rootRef = ref();
const customInputRef = ref();
const open = ref(false);
const customEmoji = ref('');

const normalizedValue = computed(() => normalizeFolderEmoticon(props.modelValue));
const mappedIconName = computed(() => getEmoticonIconName(normalizedValue.value));
const displayEmoji = computed(() => (normalizedValue.value && !mappedIconName.value ? normalizedValue.value : ''));
const displayIcon = computed(() => mappedIconName.value || props.fallbackIcon || 'folder');

function isPresetSelected(emoticon) {
  return normalizedValue.value === normalizeFolderEmoticon(emoticon);
}

function toggleOpen() {
  if(props.disabled) return;
  open.value = !open.value;
}

function close() {
  open.value = false;
}

function selectEmoticon(emoticon) {
  const normalized = normalizeFolderEmoticon(emoticon);
  emit('update:modelValue', normalized);
  customEmoji.value = '';
  close();
}

function applyCustomEmoji() {
  const normalized = normalizeFolderEmoticon(customEmoji.value);
  if(!normalized) return;
  // Take first grapheme cluster / up to 8 code units for ZWJ sequences
  const first = typeof Intl !== 'undefined' && Intl.Segmenter ?
    [...new Intl.Segmenter(undefined, {granularity: 'grapheme'}).segment(normalized)][0]?.segment || normalized :
    Array.from(normalized)[0] || normalized;
  selectEmoticon(first);
}

function handleDocumentPointerDown(event) {
  if(!open.value) return;
  if(rootRef.value && !rootRef.value.contains(event.target)) {
    close();
  }
}

function handleKeydown(event) {
  if(event.key === 'Escape' && open.value) {
    event.preventDefault();
    close();
  }
}

watch(open, async(isOpen) => {
  if(isOpen) {
    document.addEventListener('pointerdown', handleDocumentPointerDown);
    document.addEventListener('keydown', handleKeydown);
    await nextTick();
  } else {
    document.removeEventListener('pointerdown', handleDocumentPointerDown);
    document.removeEventListener('keydown', handleKeydown);
  }
});

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown);
  document.removeEventListener('keydown', handleKeydown);
});
</script>

<template lang="pug">
.folder-icon-picker(ref="rootRef" data-testid="folder-icon-picker")
  button.folder-icon-picker__trigger(
    type="button"
    data-testid="folder-icon-picker-trigger"
    :disabled="disabled"
    :aria-label="label"
    :aria-expanded="open"
    aria-haspopup="dialog"
    :class="{'is-open': open, 'has-value': !!normalizedValue}"
    @click="toggleOpen"
  )
    span.folder-icon-picker__emoji(v-if="displayEmoji" data-testid="folder-icon-picker-current-emoji") {{ displayEmoji }}
    Icon.folder-icon-picker__icon(v-else :name="displayIcon" :class="'tgico-' + displayIcon" data-testid="folder-icon-picker-current-icon")

  .folder-icon-picker__popover(
    v-if="open"
    role="dialog"
    :aria-label="label"
    data-testid="folder-icon-picker-popover"
  )
    .folder-icon-picker__header
      span.folder-icon-picker__title {{ label }}
      Button.folder-icon-picker__clear(
        v-if="normalizedValue"
        variant="ghost"
        size="xs"
        test-id="folder-icon-picker-clear"
        @click="selectEmoticon('')"
      ) Auto

    .folder-icon-picker__grid(role="listbox" :aria-label="label")
      button.folder-icon-picker__item(
        type="button"
        role="option"
        data-testid="folder-icon-option-auto"
        :aria-selected="!normalizedValue"
        :class="{'is-selected': !normalizedValue}"
        title="Auto"
        @click="selectEmoticon('')"
      )
        Icon(:name="fallbackIcon || 'folder'" :class="'tgico-' + (fallbackIcon || 'folder')")

      button.folder-icon-picker__item(
        v-for="preset in FOLDER_EMOTICON_PRESETS"
        :key="preset.emoticon"
        type="button"
        role="option"
        :data-testid="'folder-icon-option-' + preset.label.toLowerCase().replace(/\s+/g, '-')"
        :aria-selected="isPresetSelected(preset.emoticon)"
        :class="{'is-selected': isPresetSelected(preset.emoticon)}"
        :title="preset.label"
        @click="selectEmoticon(preset.emoticon)"
      )
        Icon(v-if="preset.icon" :name="preset.icon" :class="'tgico-' + preset.icon")
        span.folder-icon-picker__emoji(v-else) {{ preset.emoticon }}

    form.folder-icon-picker__custom(@submit.prevent="applyCustomEmoji")
      input.folder-icon-picker__input(
        ref="customInputRef"
        v-model="customEmoji"
        type="text"
        maxlength="8"
        placeholder="Custom emoji…"
        aria-label="Custom emoji"
        data-testid="folder-icon-picker-custom-input"
      )
      Button.folder-icon-picker__apply(
        type="submit"
        variant="primary"
        size="sm"
        icon="check"
        icon-only
        test-id="folder-icon-picker-custom-apply"
        :disabled="!customEmoji.trim()"
      )
</template>

<style scoped>
.folder-icon-picker {
  position: relative;
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
}

.folder-icon-picker__trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-space-11);
  height: var(--ds-space-11);
  padding: var(--ds-space-0);
  border: var(--ds-space-px) solid var(--ds-border-default);
  border-radius: var(--ds-radius-lg);
  background: var(--ds-surface-elevated);
  color: var(--ds-text-secondary);
  cursor: pointer;
  transition: border-color var(--ds-duration-normal) var(--ds-ease-standard), background-color var(--ds-duration-normal) var(--ds-ease-standard), color var(--ds-duration-normal) var(--ds-ease-standard);
}

.folder-icon-picker__trigger:hover,
.folder-icon-picker__trigger.is-open {
  border-color: var(--ds-accent-telegram);
  color: var(--ds-accent-telegram);
  background: var(--ds-surface-accent-subtle);
}

.folder-icon-picker__trigger.has-value {
  color: var(--ds-accent-telegram);
}

.folder-icon-picker__trigger:disabled {
  opacity: var(--ds-opacity-disabled);
  cursor: default;
}

.folder-icon-picker__icon {
  font-size: var(--ds-text-2xl);
  line-height: var(--ds-leading-none);
}

.folder-icon-picker__emoji {
  font-size: var(--ds-text-xl);
  line-height: var(--ds-leading-none);
}

.folder-icon-picker__popover {
  position: absolute;
  top: calc(100% + var(--ds-space-2));
  inset-inline-start: var(--ds-space-0);
  z-index: 20;
  width: var(--ds-menu-width);
  padding: var(--ds-space-3);
  border: var(--ds-space-px) solid var(--ds-border-default);
  border-radius: var(--ds-radius-xl);
  background: var(--ds-surface-elevated);
  color: var(--ds-text-primary);
  box-shadow: var(--ds-shadow-lg);
}

.folder-icon-picker__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-block-end: var(--ds-space-2);
}

.folder-icon-picker__title {
  font-size: var(--ds-text-base);
  font-weight: var(--ds-weight-medium);
  color: var(--ds-text-secondary);
}

.folder-icon-picker__clear {
  padding: var(--ds-space-0-5) var(--ds-space-2);
  border: none;
  border-radius: var(--ds-radius-sm);
  background: transparent;
  color: var(--ds-accent-telegram);
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-medium);
  cursor: pointer;
}

.folder-icon-picker__clear:hover {
  background: var(--ds-surface-accent-subtle);
}

.folder-icon-picker__grid {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: var(--ds-space-1);
}

.folder-icon-picker__item {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-bar-height);
  height: var(--ds-bar-height);
  padding: var(--ds-space-0);
  border: var(--ds-space-px) solid transparent;
  border-radius: var(--ds-radius-md);
  background: transparent;
  color: var(--ds-text-primary);
  font-size: var(--ds-text-xl);
  cursor: pointer;
  transition: background-color var(--ds-duration-fast) var(--ds-ease-standard), border-color var(--ds-duration-fast) var(--ds-ease-standard), color var(--ds-duration-fast) var(--ds-ease-standard);
}

.folder-icon-picker__item:hover {
  background: var(--ds-hover-surface);
}

.folder-icon-picker__item.is-selected {
  border-color: var(--ds-accent-telegram);
  background: var(--ds-surface-accent-subtle);
  color: var(--ds-accent-telegram);
}

.folder-icon-picker__custom {
  display: flex;
  align-items: center;
  gap: var(--ds-space-1-5);
  margin-block-start: var(--ds-space-2-5);
  padding-block-start: var(--ds-space-2-5);
  border-top: var(--ds-space-px) solid var(--ds-border-default);
}

.folder-icon-picker__input {
  flex: 1 1 auto;
  min-width: var(--ds-space-0);
  height: var(--ds-control-xl);
  padding: var(--ds-space-0) var(--ds-space-2-5);
  border: var(--ds-space-px) solid var(--ds-border-default);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-base);
  color: var(--ds-text-primary);
  font-size: var(--ds-text-base);
}

.folder-icon-picker__input:focus {
  outline: none;
  border-color: var(--ds-accent-telegram);
}

.folder-icon-picker__apply {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-control-xl);
  height: var(--ds-control-xl);
  padding: var(--ds-space-0);
  border: none;
  border-radius: var(--ds-radius-md);
  background: var(--ds-accent-telegram);
  color: var(--ds-on-accent);
  cursor: pointer;
}

.folder-icon-picker__apply:disabled {
  opacity: var(--ds-opacity-disabled);
  cursor: default;
}
</style>
