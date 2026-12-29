<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import uiNotificationsManager from '@lib/uiNotificationsManager';
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsRow from '@/vue/common/DsRow.vue';
import {
  createAdapterLifecycle,
  createI18nAdapter,
  createManagerAccess,
  subscribeToRootScopeEvent
} from '@/vue/adapters';
import {
  getNotificationSound,
  NOTIFICATION_SECTIONS
} from '@components/vueTabs/notificationsSettingsModel';
import {
  createRingtonesController,
  formatRingtoneDuration,
  formatRingtoneSize,
  getRingtoneDuration,
  getRingtoneName,
  keyToSound,
  soundToKey
} from '@components/vueTabs/ringtonesModel';

const props = defineProps({
  notifySettings: {type: Object, default: () => ({})},
  volume: {type: Number, default: 0.5}
});

const emit = defineEmits(['select-sound']);

const i18nAdapter = createI18nAdapter();
const managerAccess = createManagerAccess();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const activeScope = ref(NOTIFICATION_SECTIONS[0].inputKey);
const fileInputRef = ref();
const snapshot = ref({
  ringtones: [],
  limits: {maxDuration: 5, maxSize: 300 * 1024, maxCount: 100},
  isLoading: false,
  isReady: false,
  isUploading: false,
  deletingId: '',
  playingId: '',
  error: undefined
});

let controller;

i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const currentScopeSoundKey = computed(() => {
  const scopeSettings = props.notifySettings?.[activeScope.value];
  return soundToKey(getNotificationSound(scopeSettings));
});

const limitsCaption = computed(() => {
  const {maxDuration, maxSize} = snapshot.value.limits;
  return `Up to ${maxDuration}s, ${formatRingtoneSize(maxSize)}`;
});

const errorText = computed(() => {
  const err = snapshot.value.error;
  if(!err) return '';
  if(err.code === 'duration_too_long') {
    return `Audio is too long (max ${err.maxDuration || snapshot.value.limits.maxDuration}s).`;
  }
  if(err.code === 'size_too_big') {
    return `File is too large (max ${formatRingtoneSize(err.maxSize || snapshot.value.limits.maxSize)}).`;
  }
  if(err.code === 'invalid_type') {
    return 'Unsupported audio file format.';
  }
  if(err.code === 'empty_file') {
    return 'Selected audio file is empty.';
  }
  if(err.code === 'count_limit') {
    return `Maximum saved tones reached (${err.maxCount || snapshot.value.limits.maxCount}).`;
  }
  if(err.code === 'delete_failed') {
    return 'Could not remove notification sound.';
  }
  if(err.code === 'load_failed') {
    return 'Could not load saved notification sounds.';
  }
  return 'Could not upload notification sound.';
});

function selectScope(inputKey) {
  activeScope.value = inputKey;
}

function selectBuiltIn(key) {
  controller?.stopPreview();
  if(key === 'default') {
    uiNotificationsManager.testSound(props.volume);
  }
  emit('select-sound', {
    inputKey: activeScope.value,
    sound: keyToSound(key)
  });
}

function selectRingtone(doc) {
  const key = `ringtone:${String(doc.id)}`;
  emit('select-sound', {
    inputKey: activeScope.value,
    sound: keyToSound(key)
  });
  void controller?.previewRingtone(doc, props.volume);
}

function togglePreview(doc) {
  void controller?.previewRingtone(doc, props.volume);
}

async function removeRingtone(doc) {
  if(!controller) return;
  const docKey = `ringtone:${String(doc.id)}`;
  const removed = await controller.removeRingtone(doc);
  if(removed && currentScopeSoundKey.value === docKey) {
    emit('select-sound', {
      inputKey: activeScope.value,
      sound: keyToSound('default')
    });
  }
}

function triggerUpload() {
  if(snapshot.value.isUploading) return;
  fileInputRef.value?.click();
}

async function handleFileChange(event) {
  const input = event.currentTarget;
  const file = input?.files?.[0];
  if(input) {
    input.value = '';
  }
  if(!file || !controller) return;
  const uploaded = await controller.uploadFile(file);
  if(uploaded) {
    selectRingtone(uploaded);
  }
}

function ringtoneMeta(doc) {
  const parts = [];
  const duration = formatRingtoneDuration(getRingtoneDuration(doc));
  const size = formatRingtoneSize(doc?.size);
  if(duration) parts.push(duration);
  if(size) parts.push(size);
  return parts.join(' · ');
}

onMounted(() => {
  controller = createRingtonesController({
    managers: {
      appAccountManager: managerAccess.get('appAccountManager')
    },
    getAppConfig: () => import('@lib/apiManagerProxy').then(({default: proxy}) => proxy.getAppConfig())
  });
  snapshot.value = controller.getSnapshot();
  lifecycle.onDispose(controller.subscribe((nextSnapshot) => {
    snapshot.value = nextSnapshot;
  }));
  subscribeToRootScopeEvent('saved_ringtones_update', () => {
    void controller?.load(true);
  }, lifecycle);
  void controller.load();
});

onBeforeUnmount(() => {
  lifecycle.dispose();
  controller?.dispose();
});
</script>

<template lang="pug">
.sidebar-left-section-container(data-testid="notifications-ringtones")
  .sidebar-left
    .sidebar-left-section
      .sidebar-left-section-content
        .sidebar-left-h2.sidebar-left-section-name {{ t('Notifications.Sound') }}
        .ringtones-scopes(role="tablist" aria-label="Notification sound scope")
          button.ringtones-scope-tab(
            v-for="section in NOTIFICATION_SECTIONS"
            :key="section.inputKey"
            type="button"
            role="tab"
            :data-testid="'ringtones-scope-' + section.inputKey"
            :aria-selected="activeScope === section.inputKey"
            :class="{'is-active': activeScope === section.inputKey}"
            @click="selectScope(section.inputKey)"
          ) {{ t(section.name) }}

        .ringtones-list(role="radiogroup" :aria-label="t('Notifications.Sound')")
          DsRow.ringtone-row(
            clickable
            compact
            single-line
            role="radio"
            :title="t('Ugram.MessageTools.Forward.Default')"
            :selected="currentScopeSoundKey === 'default'"
            :aria-checked="currentScopeSoundKey === 'default'"
            test-id="ringtone-option-default"
            @click="selectBuiltIn('default')"
          )
            template(#leading="")
              span.ringtone-radio(:class="{'is-checked': currentScopeSoundKey === 'default'}" aria-hidden="true")
            template(#trailing="")
              DsIcon(name="unmute" size="md" muted)

          DsRow.ringtone-row(
            clickable
            compact
            single-line
            role="radio"
            title="No Sound"
            :selected="currentScopeSoundKey === 'none'"
            :aria-checked="currentScopeSoundKey === 'none'"
            test-id="ringtone-option-none"
            @click="selectBuiltIn('none')"
          )
            template(#leading="")
              span.ringtone-radio(:class="{'is-checked': currentScopeSoundKey === 'none'}" aria-hidden="true")
            template(#trailing="")
              DsIcon(name="mute" size="md" muted)

          DsRow.ringtone-row.ringtone-row--custom.is-clickable(
            v-for="doc in snapshot.ringtones"
            :key="String(doc.id)"
            compact
            single-line
            role="radio"
            tabindex="0"
            :title="getRingtoneName(doc)"
            :subtitle="ringtoneMeta(doc)"
            :selected="currentScopeSoundKey === 'ringtone:' + String(doc.id)"
            :aria-checked="currentScopeSoundKey === 'ringtone:' + String(doc.id)"
            :test-id="'ringtone-item-' + String(doc.id)"
            @click="selectRingtone(doc)"
            @keydown.enter.prevent="selectRingtone(doc)"
            @keydown.space.prevent="selectRingtone(doc)"
          )
            template(#leading="")
              span.ringtone-radio(:class="{'is-checked': currentScopeSoundKey === 'ringtone:' + String(doc.id)}" aria-hidden="true")
            template(#trailing="")
              .ringtone-actions
                button.ringtone-action-btn(
                  type="button"
                  :data-testid="'ringtone-preview-' + String(doc.id)"
                  :aria-label="snapshot.playingId === String(doc.id) ? 'Stop preview' : 'Preview sound'"
                  @click.stop="togglePreview(doc)"
                )
                  DsIcon(:name="snapshot.playingId === String(doc.id) ? 'stop' : 'play'" size="md")
                button.ringtone-action-btn.is-danger(
                  type="button"
                  :data-testid="'ringtone-delete-' + String(doc.id)"
                  :disabled="snapshot.deletingId === String(doc.id)"
                  aria-label="Delete sound"
                  @click.stop="removeRingtone(doc)"
                )
                  DsIcon(name="delete" size="md")

        .ringtones-upload
          input.ringtones-file-input(
            ref="fileInputRef"
            type="file"
            accept="audio/*,.mp3,.ogg,.wav,.m4a,.aac,.flac"
            data-testid="ringtones-file-input"
            @change="handleFileChange"
          )
          DsButton(
            variant="ghost"
            size="md"
            icon="add"
            test-id="ringtones-upload-button"
            :disabled="snapshot.isUploading"
            @click="triggerUpload"
          ) {{ snapshot.isUploading ? 'Uploading…' : 'Upload Sound' }}

        p.ringtones-error(v-if="errorText" role="alert" data-testid="ringtones-error") {{ errorText }}
  .sidebar-left-section-caption.sidebar-left-section-content {{ limitsCaption }}
</template>

<style scoped>
.ringtones-scopes {
  display: flex;
  gap: var(--ds-space-1-5);
  margin-block: var(--ds-space-2) var(--ds-space-3);
  padding: var(--ds-space-1);
  border-radius: var(--ds-radius-lg);
  background: var(--ds-surface-base);
  border: var(--ds-space-px) solid var(--ds-border-default);
}

.ringtones-scope-tab {
  flex: 1 1 0;
  min-width: var(--ds-space-0);
  padding: var(--ds-space-1-5) var(--ds-space-2);
  border: none;
  border-radius: var(--ds-radius-md);
  background: transparent;
  color: var(--ds-text-secondary);
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-medium);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition: background-color var(--ds-duration-normal) var(--ds-ease-standard), color var(--ds-duration-normal) var(--ds-ease-standard);
}

.ringtones-scope-tab.is-active {
  background: var(--ds-accent-telegram);
  color: var(--ds-on-accent);
}

.ringtones-list {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-1);
}

.ringtone-row--custom {
  padding-inline-end: var(--ds-space-1-5);
}

.ringtone-radio {
  flex: 0 0 auto;
  width: var(--ds-space-4-5);
  height: var(--ds-space-4-5);
  border: var(--ds-border-width-medium) solid var(--ds-text-secondary);
  border-radius: var(--ds-radius-pill);
  position: relative;
  transition: border-color var(--ds-duration-normal) var(--ds-ease-standard);
}

.ringtone-radio.is-checked {
  border-color: var(--ds-accent-telegram);
}

.ringtone-radio.is-checked::after {
  content: '';
  position: absolute;
  inset: var(--ds-space-0-75);
  border-radius: var(--ds-radius-pill);
  background: var(--ds-accent-telegram);
}

.ringtone-actions {
  display: flex;
  align-items: center;
  gap: var(--ds-space-1);
  flex: 0 0 auto;
}

.ringtone-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-control-xl);
  height: var(--ds-control-xl);
  padding: var(--ds-space-0);
  border: none;
  border-radius: var(--ds-radius-pill);
  background: transparent;
  color: var(--ds-text-secondary);
  cursor: pointer;
}

.ringtone-action-btn:hover {
  background: var(--ds-hover-surface);
  color: var(--ds-accent-telegram);
}

.ringtone-action-btn.is-danger:hover {
  color: var(--ds-danger);
}

.ringtone-action-btn:disabled {
  opacity: var(--ds-opacity-disabled);
  cursor: default;
}

.ringtones-upload {
  margin-block-start: var(--ds-space-2);
}

.ringtones-file-input {
  display: none;
}

.ringtones-error {
  margin: var(--ds-space-2) var(--ds-space-0) var(--ds-space-0);
  font-size: var(--ds-text-sm);
  color: var(--ds-danger);
}
</style>
