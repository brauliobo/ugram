<script setup>
import {computed, ref, shallowRef} from 'vue';
import Button from '@/vue/common/buttons/Button.vue';
import TogglePill from '@/vue/common/buttons/TogglePill.vue';
import Icon from '@/vue/common/display/Icon.vue';
import {getProfileInitials} from './profilePresentation';

const PEER_COLOR_INDICES = [0, 1, 2, 3, 4, 5, 6];

const props = defineProps({
  peerName: {type: String, default: ''},
  channelColor: {type: Number, default: undefined},
  profileColor: {type: Number, default: undefined},
  defaultColorIndex: {type: Number, default: 0},
  defaultProfileColorIndex: {type: Number, default: undefined},
  boostsLevel: {type: Number, default: undefined},
  hasEmojiStatus: {type: Boolean, default: false},
  disabled: {type: Boolean, default: false},
  t: {type: Function, required: true}
});

const emit = defineEmits(['update:channelColor', 'update:profileColor', 'pick-emoji-status']);

const activeTab = ref('name');
const emojiAnchor = shallowRef();

function normalizeColorIndex(index) {
  return ((Number(index || 0) % 7) + 7) % 7;
}

function colorClass(index) {
  return `peer-accent-${normalizeColorIndex(index)}`;
}

const isProfileTab = computed(() => activeTab.value === 'profile');

const activeColor = computed(() => (
  isProfileTab.value ? props.profileColor : props.channelColor
));

const effectiveNameIndex = computed(() => (
  normalizeColorIndex(props.channelColor !== undefined ? props.channelColor : props.defaultColorIndex)
));

const effectiveProfileIndex = computed(() => (
  normalizeColorIndex(
    props.profileColor !== undefined ?
      props.profileColor :
      (props.defaultProfileColorIndex !== undefined ? props.defaultProfileColorIndex : props.defaultColorIndex)
  )
));

const effectiveIndex = computed(() => (
  isProfileTab.value ? effectiveProfileIndex.value : effectiveNameIndex.value
));

const previewPeerName = computed(() => props.peerName || props.t('ChatAppearance'));
const previewInitials = computed(() => getProfileInitials(previewPeerName.value) || 'T');
const showBoostsLevel = computed(() => props.boostsLevel !== undefined && props.boostsLevel !== null);

function selectTab(tab) {
  if(props.disabled) {
    return;
  }
  activeTab.value = tab;
}

function selectColor(value) {
  if(props.disabled) {
    return;
  }
  emit(isProfileTab.value ? 'update:profileColor' : 'update:channelColor', value);
}

function pickEmojiStatus() {
  if(props.disabled) {
    return;
  }
  emit('pick-emoji-status', emojiAnchor.value?.$el || emojiAnchor.value);
}
</script>

<template lang="pug">
.peer-appearance-picker(data-testid="peer-appearance-picker")
  .peer-appearance-header
    .peer-appearance-tabs(role="tablist" :aria-label="t('ChatAppearance')")
      TogglePill.peer-appearance-tab(
        variant="subtle"
        size="sm"
        role="tab"
        :active="!isProfileTab"
        :aria-selected="!isProfileTab ? 'true' : 'false'"
        :disabled="disabled"
        :label="t('EditProfile.FirstNameLabel')"
        test-id="peer-appearance-tab-name"
        @click="selectTab('name')"
      )
      TogglePill.peer-appearance-tab(
        variant="subtle"
        size="sm"
        role="tab"
        :active="isProfileTab"
        :aria-selected="isProfileTab ? 'true' : 'false'"
        :disabled="disabled"
        :label="t('Profile')"
        test-id="peer-appearance-tab-profile"
        @click="selectTab('profile')"
      )
    span.peer-appearance-boost-badge(v-if="showBoostsLevel" data-testid="peer-appearance-boost-level")
      Icon.peer-appearance-boost-icon(name="boosts")
      span {{ t('BoostsLevel', [boostsLevel]) }}

  .peer-appearance-preview-card(
    :class="[colorClass(effectiveIndex), {'is-profile': isProfileTab}]"
    data-testid="peer-appearance-preview"
  )
    .peer-appearance-bubble(v-if="!isProfileTab" data-testid="peer-appearance-message-preview")
      .peer-appearance-bubble-author {{ previewPeerName }}
      .peer-appearance-bubble-reply
        .peer-appearance-bubble-reply-title {{ previewPeerName }}
        .peer-appearance-bubble-reply-text {{ t('MessagePreview') }}
      .peer-appearance-bubble-text {{ t('PushNotification.Message.NoPreview') }}
    .peer-appearance-profile-banner(v-else="" data-testid="peer-appearance-profile-preview")
      span.peer-appearance-profile-avatar(aria-hidden="true") {{ previewInitials }}
      .peer-appearance-profile-meta
        strong.peer-appearance-profile-name {{ previewPeerName }}
        small.peer-appearance-profile-sub {{ t('Profile') }}

  .peer-appearance-swatches(role="radiogroup" :aria-label="t('ChatColor')")
    TogglePill.peer-appearance-default(
      variant="surface"
      size="sm"
      role="radio"
      :active="activeColor === undefined"
      :aria-checked="activeColor === undefined ? 'true' : 'false'"
      :disabled="disabled"
      :label="t('ChatColorDefault')"
      test-id="peer-color-default"
      @click="selectColor(undefined)"
    )
    button.peer-appearance-swatch(
      v-for="colorIndex in PEER_COLOR_INDICES"
      :key="colorIndex"
      type="button"
      role="radio"
      :class="[colorClass(colorIndex), {'is-active': activeColor === colorIndex}]"
      :aria-label="t(`ChatColorOption${colorIndex + 1}`)"
      :aria-checked="activeColor === colorIndex ? 'true' : 'false'"
      :disabled="disabled"
      :data-testid="`peer-color-swatch-${colorIndex}`"
      @click="selectColor(colorIndex)"
    )
      Icon.peer-appearance-swatch-check(v-if="activeColor === colorIndex" name="check")

  Button.peer-appearance-emoji-row(
    ref="emojiAnchor"
    variant="subtle"
    size="md"
    full-width
    :disabled="disabled"
    test-id="edit-chat-emoji-status"
    @click="pickEmojiStatus"
  )
    Icon.peer-appearance-emoji-icon(name="smile")
    span.peer-appearance-emoji-label {{ t('ChatEmojiStatus') }}
    span.peer-appearance-emoji-value(v-if="hasEmojiStatus") {{ t('PrivacyAndSecurity.Item.On') }}
</template>

<style scoped lang="scss">
@use './editPeerModal';

.peer-appearance-picker {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-3);
  padding: var(--ds-space-2-5) var(--ds-space-5) var(--ds-space-3-5);
  background: var(--ds-surface-subtle);
  border-top: var(--ds-border-subtle-line);
  border-bottom: var(--ds-border-subtle-line);
}

.peer-appearance-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-2);
}

.peer-appearance-tabs {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-1);
  padding: var(--ds-space-0-5);
  border: var(--ds-border-subtle-line);
  border-radius: var(--ds-radius-pill);
  background: var(--surface-color);
}

.peer-appearance-tab {
  min-height: var(--ds-space-6-5);
  padding: 0 var(--ds-space-3);
  border: 0;
  border-radius: var(--ds-radius-pill);
  background: transparent;
  color: var(--secondary-text-color);
  font-family: inherit;
  font-size: var(--ds-text-xs);
  font-weight: var(--ds-weight-semibold);
  cursor: pointer;
  transition:
    background-color var(--ds-duration-fast) var(--ds-ease-standard),
    color var(--ds-duration-fast) var(--ds-ease-standard);
}

.peer-appearance-tab.is-active {
  background: color-mix(in srgb, var(--ds-accent-telegram) var(--ds-pct-14), transparent);
  color: var(--ds-accent-telegram);
}

.peer-appearance-boost-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-1);
  padding: var(--ds-space-0-5) var(--ds-space-2);
  border-radius: var(--ds-radius-pill);
  background: color-mix(in srgb, var(--ds-accent-telegram) var(--ds-pct-12), transparent);
  color: var(--ds-accent-telegram);
  font-size: var(--ds-text-xs);
  font-weight: var(--ds-weight-semibold);
  line-height: var(--ds-leading-tight);
}

.peer-appearance-boost-icon {
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-none);
}

.peer-appearance-preview-card {
  padding: var(--ds-space-3);
  border-radius: var(--ds-radius-lg);
  border: var(--ds-border-subtle-line);
  background: color-mix(in srgb, var(--peer-accent-color, var(--ds-accent-telegram)) var(--ds-pct-10), var(--surface-color));
}

.peer-appearance-preview-card.is-profile {
  background: linear-gradient(
    140deg,
    color-mix(in srgb, var(--peer-accent-color, var(--ds-accent-telegram)) var(--ds-pct-25), var(--surface-color)),
    color-mix(in srgb, var(--peer-accent-color, var(--ds-accent-telegram)) var(--ds-pct-12), var(--surface-color))
  );
}

.peer-appearance-bubble {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-1-5);
  padding: var(--ds-space-2-5) var(--ds-space-3);
  border-radius: var(--ds-radius-lg);
  background: var(--surface-color);
  box-shadow: var(--ds-shadow-sm);
}

.peer-appearance-bubble-author {
  color: var(--peer-accent-color, var(--ds-accent-telegram));
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-semibold);
  line-height: var(--ds-leading-tight);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.peer-appearance-bubble-reply {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-0-5);
  padding: var(--ds-space-1) var(--ds-space-2);
  border-left: var(--ds-border-width-thick) solid var(--peer-accent-color, var(--ds-accent-telegram));
  border-radius: var(--ds-radius-xs);
  background: color-mix(in srgb, var(--peer-accent-color, var(--ds-accent-telegram)) var(--ds-pct-12), transparent);
}

.peer-appearance-bubble-reply-title {
  color: var(--peer-accent-color, var(--ds-accent-telegram));
  font-size: var(--ds-text-xs);
  font-weight: var(--ds-weight-semibold);
  line-height: var(--ds-leading-tight);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.peer-appearance-bubble-reply-text {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-tight);
}

.peer-appearance-bubble-text {
  color: var(--primary-text-color);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-snug);
}

.peer-appearance-profile-banner {
  display: flex;
  align-items: center;
  gap: var(--ds-space-3);
}

.peer-appearance-profile-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 var(--ds-space-11);
  width: var(--ds-space-11);
  height: var(--ds-space-11);
  border-radius: var(--ds-radius-round);
  background: var(--peer-accent-color, var(--ds-accent-telegram));
  color: var(--ds-on-accent);
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-bold);
}

.peer-appearance-profile-meta {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-0-5);
  min-width: 0;
}

.peer-appearance-profile-name {
  color: var(--primary-text-color);
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-semibold);
  line-height: var(--ds-leading-tight);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.peer-appearance-profile-sub {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-tight);
}

.peer-appearance-swatches {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ds-space-2);
}

.peer-appearance-default {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: var(--ds-space-7);
  padding: 0 var(--ds-space-2-5);
  border: var(--ds-border-subtle-line);
  border-radius: var(--ds-radius-pill);
  background: var(--surface-color);
  color: var(--primary-text-color);
  font-family: inherit;
  font-size: var(--ds-text-xs);
  font-weight: var(--ds-weight-medium);
  cursor: pointer;
  transition:
    border-color var(--ds-duration-fast) var(--ds-ease-standard),
    color var(--ds-duration-fast) var(--ds-ease-standard);
}

.peer-appearance-default.is-active {
  border-color: var(--ds-accent-telegram);
  color: var(--ds-accent-telegram);
  box-shadow: var(--ds-ring-accent);
}

.peer-appearance-swatch {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-space-7);
  height: var(--ds-space-7);
  padding: 0;
  border: var(--ds-border-medium-transparent);
  border-radius: var(--ds-radius-round);
  background: var(--peer-accent-color, var(--ds-accent-telegram));
  color: var(--ds-on-accent);
  cursor: pointer;
  transition: transform var(--ds-duration-fast) var(--ds-ease-standard);
}

.peer-appearance-swatch:hover:not(:disabled) {
  transform: scale(1.08);
}

.peer-appearance-swatch.is-active {
  border-color: var(--surface-color);
  box-shadow: var(--ds-ring-accent);
}

.peer-appearance-swatch-check {
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-none);
  color: var(--ds-on-accent);
}

.peer-appearance-emoji-row.ds-button {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: var(--ds-space-3);
  width: 100%;
  min-height: 0;
  padding: var(--ds-space-2) var(--ds-space-2-5);
  border: var(--ds-border-subtle-line);
  border-radius: var(--ds-radius-md);
  background: var(--surface-color);
  color: var(--primary-text-color);
  font-family: inherit;
  font-size: var(--ds-text-md);
  font-weight: inherit;
  text-align: start;
  cursor: pointer;
  box-sizing: border-box;
  transition: background-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.peer-appearance-emoji-row :deep(.ds-button__label) {
  display: contents;
}

.peer-appearance-emoji-row.ds-button:hover:not(:disabled),
.peer-appearance-emoji-row.ds-button:focus-visible:not(:disabled) {
  background: var(--ds-hover-surface);
  color: var(--primary-text-color);
  outline: none;
}

.peer-appearance-emoji-icon {
  font-size: var(--ds-text-xl-lg);
  color: var(--secondary-text-color);
}

.peer-appearance-emoji-label {
  flex: 1 1 auto;
  min-width: 0;
}

.peer-appearance-emoji-value {
  color: var(--ds-accent-telegram);
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-medium);
}
</style>
