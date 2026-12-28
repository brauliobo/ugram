<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';
import uiNotificationsManager from '@lib/uiNotificationsManager';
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
          button.ringtone-row(
            type="button"
            role="radio"
            data-testid="ringtone-option-default"
            :aria-checked="currentScopeSoundKey === 'default'"
            :class="{'is-selected': currentScopeSoundKey === 'default'}"
            @click="selectBuiltIn('default')"
          )
            span.ringtone-radio(:class="{'is-checked': currentScopeSoundKey === 'default'}")
            span.ringtone-info
              span.ringtone-name {{ t('Ugram.MessageTools.Forward.Default') }}
            span.tgico.tgico-unmute.ringtone-trailing-icon {{ getIconContent('unmute') }}

          button.ringtone-row(
            type="button"
            role="radio"
            data-testid="ringtone-option-none"
            :aria-checked="currentScopeSoundKey === 'none'"
            :class="{'is-selected': currentScopeSoundKey === 'none'}"
            @click="selectBuiltIn('none')"
          )
            span.ringtone-radio(:class="{'is-checked': currentScopeSoundKey === 'none'}")
            span.ringtone-info
              span.ringtone-name No Sound
            span.tgico.tgico-mute.ringtone-trailing-icon {{ getIconContent('mute') }}

          .ringtone-row.ringtone-row--custom(
            v-for="doc in snapshot.ringtones"
            :key="String(doc.id)"
            :data-testid="'ringtone-item-' + String(doc.id)"
            :class="{'is-selected': currentScopeSoundKey === 'ringtone:' + String(doc.id)}"
          )
            button.ringtone-select(
              type="button"
              role="radio"
              :aria-checked="currentScopeSoundKey === 'ringtone:' + String(doc.id)"
              @click="selectRingtone(doc)"
            )
              span.ringtone-radio(:class="{'is-checked': currentScopeSoundKey === 'ringtone:' + String(doc.id)}")
              span.ringtone-info
                span.ringtone-name {{ getRingtoneName(doc) }}
                span.ringtone-meta(v-if="ringtoneMeta(doc)") {{ ringtoneMeta(doc) }}
            .ringtone-actions
              button.ringtone-action-btn(
                type="button"
                :data-testid="'ringtone-preview-' + String(doc.id)"
                :aria-label="snapshot.playingId === String(doc.id) ? 'Stop preview' : 'Preview sound'"
                @click.stop="togglePreview(doc)"
              )
                span.tgico(:class="snapshot.playingId === String(doc.id) ? 'tgico-stop' : 'tgico-play'") {{ getIconContent(snapshot.playingId === String(doc.id) ? 'stop' : 'play') }}
              button.ringtone-action-btn.is-danger(
                type="button"
                :data-testid="'ringtone-delete-' + String(doc.id)"
                :disabled="snapshot.deletingId === String(doc.id)"
                aria-label="Delete sound"
                @click.stop="removeRingtone(doc)"
              )
                span.tgico.tgico-delete {{ getIconContent('delete') }}

        .ringtones-upload
          input.ringtones-file-input(
            ref="fileInputRef"
            type="file"
            accept="audio/*,.mp3,.ogg,.wav,.m4a,.aac,.flac"
            data-testid="ringtones-file-input"
            @change="handleFileChange"
          )
          button.btn-primary.primary.btn-transparent.ringtones-upload-btn(
            type="button"
            data-testid="ringtones-upload-button"
            :disabled="snapshot.isUploading"
            @click="triggerUpload"
          )
            span.tgico.tgico-add {{ getIconContent('add') }}
            span {{ snapshot.isUploading ? 'Uploading…' : 'Upload Sound' }}

        p.ringtones-error(v-if="errorText" role="alert" data-testid="ringtones-error") {{ errorText }}
  .sidebar-left-section-caption.sidebar-left-section-content {{ limitsCaption }}
</template>

<style scoped>
.ringtones-scopes {
  display: flex;
  gap: 0.375rem;
  margin-block: 0.5rem 0.75rem;
  padding: 0.25rem;
  border-radius: 0.625rem;
  background: var(--background-color-true, var(--surface-color));
  border: 1px solid var(--border-color);
}

.ringtones-scope-tab {
  flex: 1 1 0;
  min-width: 0;
  padding: 0.375rem 0.5rem;
  border: none;
  border-radius: 0.4375rem;
  background: transparent;
  color: var(--secondary-text-color);
  font-size: 0.8125rem;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.ringtones-scope-tab.is-active {
  background: var(--primary-color);
  color: var(--surface-color);
}

.ringtones-list {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.ringtone-row {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  width: 100%;
  min-height: 2.75rem;
  padding: 0.375rem 0.625rem;
  border: none;
  border-radius: 0.625rem;
  background: transparent;
  color: var(--primary-text-color);
  text-align: start;
  cursor: pointer;
  transition: background-color 0.12s ease;
}

.ringtone-row:hover {
  background: var(--light-secondary-text-color, var(--border-color));
}

.ringtone-row.is-selected {
  background: var(--light-filled-primary-color, var(--surface-color));
}

.ringtone-row--custom {
  padding-inline-end: 0.375rem;
}

.ringtone-select {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  flex: 1 1 auto;
  min-width: 0;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  text-align: start;
  cursor: pointer;
}

.ringtone-radio {
  flex: 0 0 auto;
  width: 1.125rem;
  height: 1.125rem;
  border: 2px solid var(--secondary-text-color);
  border-radius: 50%;
  position: relative;
  transition: border-color 0.15s ease;
}

.ringtone-radio.is-checked {
  border-color: var(--primary-color);
}

.ringtone-radio.is-checked::after {
  content: '';
  position: absolute;
  inset: 0.1875rem;
  border-radius: 50%;
  background: var(--primary-color);
}

.ringtone-info {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
}

.ringtone-name {
  font-size: 0.9375rem;
  color: var(--primary-text-color);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ringtone-meta {
  font-size: 0.75rem;
  color: var(--secondary-text-color);
}

.ringtone-trailing-icon {
  color: var(--secondary-text-color);
  font-size: 1.125rem;
}

.ringtone-actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  flex: 0 0 auto;
}

.ringtone-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--secondary-text-color);
  cursor: pointer;
}

.ringtone-action-btn:hover {
  background: var(--light-secondary-text-color, var(--border-color));
  color: var(--primary-color);
}

.ringtone-action-btn.is-danger:hover {
  color: var(--danger-color);
}

.ringtone-action-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.ringtones-upload {
  margin-block-start: 0.5rem;
}

.ringtones-file-input {
  display: none;
}

.ringtones-upload-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.ringtones-error {
  margin: 0.5rem 0 0;
  font-size: 0.8125rem;
  color: var(--danger-color);
}
</style>
