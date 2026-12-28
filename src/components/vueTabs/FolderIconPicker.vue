<script setup vapor>
import {computed, nextTick, onBeforeUnmount, ref, watch} from 'vue';
import {getIconContent} from '@components/icon';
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
    span.tgico.folder-icon-picker__icon(v-else :class="'tgico-' + displayIcon" data-testid="folder-icon-picker-current-icon") {{ getIconContent(displayIcon) }}

  .folder-icon-picker__popover(
    v-if="open"
    role="dialog"
    :aria-label="label"
    data-testid="folder-icon-picker-popover"
  )
    .folder-icon-picker__header
      span.folder-icon-picker__title {{ label }}
      button.folder-icon-picker__clear(
        v-if="normalizedValue"
        type="button"
        data-testid="folder-icon-picker-clear"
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
        span.tgico(:class="'tgico-' + (fallbackIcon || 'folder')") {{ getIconContent(fallbackIcon || 'folder') }}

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
        span.tgico(v-if="preset.icon" :class="'tgico-' + preset.icon") {{ getIconContent(preset.icon) }}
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
      button.folder-icon-picker__apply(
        type="submit"
        data-testid="folder-icon-picker-custom-apply"
        :disabled="!customEmoji.trim()"
      )
        span.tgico.tgico-check {{ getIconContent('check') }}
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
  width: 2.75rem;
  height: 2.75rem;
  padding: 0;
  border: 1px solid var(--border-color);
  border-radius: 0.75rem;
  background: var(--surface-color);
  color: var(--secondary-text-color);
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
}

.folder-icon-picker__trigger:hover,
.folder-icon-picker__trigger.is-open {
  border-color: var(--primary-color);
  color: var(--primary-color);
  background: var(--light-filled-primary-color, var(--surface-color));
}

.folder-icon-picker__trigger.has-value {
  color: var(--primary-color);
}

.folder-icon-picker__trigger:disabled {
  opacity: 0.5;
  cursor: default;
}

.folder-icon-picker__icon {
  font-size: 1.375rem;
  line-height: 1;
}

.folder-icon-picker__emoji {
  font-size: 1.25rem;
  line-height: 1;
}

.folder-icon-picker__popover {
  position: absolute;
  top: calc(100% + 0.5rem);
  inset-inline-start: 0;
  z-index: 20;
  width: 17.5rem;
  padding: 0.75rem;
  border: 1px solid var(--border-color);
  border-radius: 0.875rem;
  background: var(--surface-color);
  color: var(--primary-text-color);
  box-shadow: 0 0.5rem 1.75rem var(--menu-box-shadow-color, var(--border-color));
}

.folder-icon-picker__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-block-end: 0.5rem;
}

.folder-icon-picker__title {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--secondary-text-color);
}

.folder-icon-picker__clear {
  padding: 0.125rem 0.5rem;
  border: none;
  border-radius: 0.375rem;
  background: transparent;
  color: var(--primary-color);
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
}

.folder-icon-picker__clear:hover {
  background: var(--light-filled-primary-color, var(--border-color));
}

.folder-icon-picker__grid {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 0.25rem;
}

.folder-icon-picker__item {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.375rem;
  height: 2.375rem;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 0.5rem;
  background: transparent;
  color: var(--primary-text-color);
  font-size: 1.25rem;
  cursor: pointer;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}

.folder-icon-picker__item:hover {
  background: var(--light-secondary-text-color, var(--border-color));
}

.folder-icon-picker__item.is-selected {
  border-color: var(--primary-color);
  background: var(--light-filled-primary-color, var(--surface-color));
  color: var(--primary-color);
}

.folder-icon-picker__custom {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  margin-block-start: 0.625rem;
  padding-block-start: 0.625rem;
  border-top: 1px solid var(--border-color);
}

.folder-icon-picker__input {
  flex: 1 1 auto;
  min-width: 0;
  height: 2rem;
  padding: 0 0.625rem;
  border: 1px solid var(--border-color);
  border-radius: 0.5rem;
  background: var(--background-color-true, var(--surface-color));
  color: var(--primary-text-color);
  font-size: 0.875rem;
}

.folder-icon-picker__input:focus {
  outline: none;
  border-color: var(--primary-color);
}

.folder-icon-picker__apply {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  padding: 0;
  border: none;
  border-radius: 0.5rem;
  background: var(--primary-color);
  color: var(--surface-color);
  cursor: pointer;
}

.folder-icon-picker__apply:disabled {
  opacity: 0.45;
  cursor: default;
}
</style>
