<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import useAppSettings from '@/vue/composables/useAppSettings';
import MicrophoneLevelMeter from '@/vue/call/MicrophoneLevelMeter.vue';
import applyDeviceToActiveCall from '@lib/calls/applyDeviceToActiveCall';
import callsController from '@lib/calls/callsController';
import groupCallsController from '@lib/calls/groupCallsController';
import shouldMirrorVideoTrack from '@lib/calls/helpers/shouldMirrorVideoTrack';
import {applyCallOutputVolume, normalizeCallOutputVolume} from '@components/call/callSettingsController';
import SpeakersCameraDevicePicker from '@components/vueTabs/SpeakersCameraDevicePicker.vue';
import {createSpeakersCameraController} from '@components/vueTabs/speakersAndCameraController';
import {createSpeakersCameraState, getDeviceSettingKey} from '@components/vueTabs/speakersAndCameraModel';
import '@components/call/settingsPopup.scss';

const props = defineProps({
  accountManager: {type: Object, required: false},
  acquireStream: {type: Function, required: false},
  applyDeviceToActiveCall: {type: Function, required: false},
  getVideoConstraints: {type: Function, required: false},
  i18nAdapter: {type: Object, required: false},
  mediaDevices: {type: Object, required: false},
  settingsAdapter: {type: Object, required: false}
});
const {adapter: settingsAdapter, settings} = useAppSettings(props.settingsAdapter);
const accountManager = props.accountManager || createManagerAccess().get('appAccountManager');
const i18nAdapter = props.i18nAdapter || createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const state = reactive(createSpeakersCameraState(settings.value));
const languageVersion = ref(0);
const videoElement = ref();
const microphoneMeterOptions = reactive({deviceId: state.microphoneId || undefined});
const controller = createSpeakersCameraController({
  accountManager,
  acquireStream: props.acquireStream,
  applyDeviceToActiveCall: props.applyDeviceToActiveCall || applyDeviceToActiveCall,
  getVideoConstraints: props.getVideoConstraints,
  mediaDevices: props.mediaDevices,
  settingsAdapter,
  state
});

i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const isRTL = computed(() => {
  languageVersion.value;
  return i18nAdapter.getSnapshot().isRTL;
});
const defaultDeviceLabel = computed(() => t('CallSettings.DeviceDefault'));
const speakerVolume = computed(() => normalizeCallOutputVolume(settings.value.callDevices?.speakerVolume));
const speakerVolumePercent = computed(() => `${Math.round(speakerVolume.value * 100)}%`);
const speakerLabel = computed(() => controller.getDeviceLabel('speaker', state.speakerId, defaultDeviceLabel.value));
const microphoneLabel = computed(() => controller.getDeviceLabel('microphone', state.microphoneId, defaultDeviceLabel.value));
const cameraLabel = computed(() => controller.getDeviceLabel('camera', state.cameraId, defaultDeviceLabel.value));
const isMirrored = computed(() => shouldMirrorVideoTrack(state.previewStream?.getVideoTracks()[0]));
const pickerDevices = computed(() => state.pickerKind ? controller.devicesFor(state.pickerKind) : []);
const pickerCurrentId = computed(() => {
  return state.pickerKind ? state[getDeviceSettingKey(state.pickerKind)] : '';
});
const pickerTitle = computed(() => ({
  camera: t('CallSettings.CameraSection'),
  microphone: t('CallSettings.InputSection'),
  speaker: t('CallSettings.OutputSection')
})[state.pickerKind] || '');

function getChecked(event) {
  return event.currentTarget.checked;
}

function deviceAriaLabel(label, value) {
  return `${label}: ${value}`;
}

function onSpeakerVolumeInput(event) {
  const nextVolume = normalizeCallOutputVolume(event.currentTarget.value);
  const activeCall = callsController.currentCall || groupCallsController.groupCall;
  applyCallOutputVolume(activeCall, nextVolume);
  void settingsAdapter.setPath(['callDevices', 'speakerVolume'], nextVolume);
}

watch(settings, (nextSettings) => controller.syncSettings(nextSettings));
watch(() => state.microphoneId, (deviceId) => {
  microphoneMeterOptions.deviceId = deviceId || undefined;
});
watch(() => state.previewStream, async(stream) => {
  await nextTick();
  if(videoElement.value) videoElement.value.srcObject = stream || null;
}, {immediate: true});

onMounted(() => {
  void controller.start();
});

onBeforeUnmount(() => {
  controller.dispose();
  lifecycle.dispose();
  if(videoElement.value) videoElement.value.srcObject = null;
});
</script>

<template lang="pug">
div.speakers-camera-settings(
  data-testid="speakers-camera-settings"
  :aria-busy="state.authLoading || state.devicesLoading"
  :dir="isRTL ? 'rtl' : 'ltr'"
)
  .speakers-camera-alert(v-if="state.devicesError" role="alert" data-testid="speakers-camera-devices-error")
    span {{ state.devicesError }}
    button.btn-primary.btn-transparent(type="button" @click="controller.refreshDevices()") {{ t('Community.Retry') }}

  .sidebar-left-section-container(data-testid="speakers-camera-output-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('CallSettings.OutputSection') }}
          button.row.no-subtitle.row-clickable.hover-effect(
            type="button"
            data-testid="speakers-camera-output"
            :aria-label="deviceAriaLabel(t('CallSettings.OutputDevice'), speakerLabel)"
            @click="controller.openPicker('speaker')"
          )
            .row-title-row.row-row
              .row-title {{ t('CallSettings.OutputDevice') }}
              .row-title.row-title-right.row-title-right-secondary {{ speakerLabel }}
          .speakers-camera-volume-row(data-testid="speakers-camera-output-volume-row")
            .speakers-camera-volume-header
              label.speakers-camera-volume-label(for="speakers-camera-output-volume") Output Volume
              span.speakers-camera-volume-value(data-testid="speakers-camera-output-volume-value") {{ speakerVolumePercent }}
            input#speakers-camera-output-volume.speakers-camera-volume-slider(
              type="range"
              min="0"
              max="1"
              step="0.01"
              data-testid="speakers-camera-output-volume"
              :value="speakerVolume"
              aria-label="Output Volume"
              @input="onSpeakerVolumeInput"
            )

  .sidebar-left-section-container(data-testid="speakers-camera-input-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('CallSettings.InputSection') }}
          button.row.no-subtitle.row-clickable.hover-effect(
            type="button"
            data-testid="speakers-camera-microphone"
            :aria-label="deviceAriaLabel(t('CallSettings.InputDevice'), microphoneLabel)"
            @click="controller.openPicker('microphone')"
          )
            .row-title-row.row-row
              .row-title {{ t('CallSettings.InputDevice') }}
              .row-title.row-title-right.row-title-right-secondary {{ microphoneLabel }}
          .speakers-and-camera-meter-wrap(data-testid="speakers-camera-meter")
            MicrophoneLevelMeter(:options="microphoneMeterOptions")

  .sidebar-left-section-container(data-testid="speakers-camera-camera-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('CallSettings.CameraSection') }}
          button.row.no-subtitle.row-clickable.hover-effect(
            type="button"
            data-testid="speakers-camera-camera"
            :aria-label="deviceAriaLabel(t('CallSettings.Camera'), cameraLabel)"
            @click="controller.openPicker('camera')"
          )
            .row-title-row.row-row
              .row-title {{ t('CallSettings.Camera') }}
              .row-title.row-title-right.row-title-right-secondary {{ cameraLabel }}
          .speakers-camera-preview-status(v-if="state.previewLoading" role="status" data-testid="speakers-camera-preview-loading") {{ t('Loading') }}
          .speakers-camera-preview-status.speakers-camera-preview-error(v-else-if="state.previewError" role="alert" data-testid="speakers-camera-preview-error")
            span {{ state.previewError }}
            button.btn-primary.btn-transparent(type="button" @click="controller.startCameraPreview()") {{ t('Community.Retry') }}
          .speakers-and-camera-preview(v-else="" data-testid="speakers-camera-preview")
            video.speakers-and-camera-preview-video(
              ref="videoElement"
              :class="{'call-video-mirror': isMirrored}"
              autoplay
              playsinline
              muted
            )

  .sidebar-left-section-container(v-if="state.currentAuthorization" data-testid="speakers-camera-accept-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          label.row.no-subtitle.hover-effect
            .row-title-row.row-row
              .row-title {{ t('CallSettings.AcceptCalls') }}
              .row-title.row-title-right
                .checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    data-testid="speakers-camera-accept-calls"
                    :checked="state.acceptCalls"
                    :disabled="state.acceptCallsSaving"
                    :aria-label="t('CallSettings.AcceptCalls')"
                    @change="controller.toggleAcceptCalls(getChecked($event))"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('CallSettings.AcceptCalls.Caption') }}

  .speakers-camera-alert(v-if="state.authError" role="alert" data-testid="speakers-camera-auth-error")
    span {{ state.authError }}
    button.btn-primary.btn-transparent(v-if="!state.currentAuthorization" type="button" @click="controller.loadAuthorization()") {{ t('Community.Retry') }}
  .speakers-camera-alert(v-if="state.deviceSaveError" role="alert" data-testid="speakers-camera-save-error") {{ state.deviceSaveError }}

  SpeakersCameraDevicePicker(
    :open="Boolean(state.pickerKind)"
    :title="pickerTitle"
    :devices="pickerDevices"
    :current-id="pickerCurrentId"
    :loading="state.devicesLoading"
    :error="state.devicesError"
    :rtl="isRTL"
    :default-label="defaultDeviceLabel"
    :empty-label="t('CallSettings.NoDevices')"
    :retry-label="t('Community.Retry')"
    :close-label="t('Close')"
    :loading-label="t('Loading')"
    @close="controller.closePicker()"
    @retry="controller.refreshDevices()"
    @select="controller.selectPickerDevice($event)"
  )
</template>

<style scoped lang="scss">
.speakers-camera-settings {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: var(--ds-space-3);
  padding: var(--ds-space-3) var(--ds-space-3) var(--ds-space-6);
}

.speakers-camera-settings > .sidebar-left-section-container {
  overflow: hidden;
  margin: 0;
  border-radius: var(--ds-radius-xl);
}

.speakers-camera-settings .sidebar-left-section-content {
  min-width: 0;
}

.speakers-camera-settings .row-title-right-secondary {
  max-width: min(52%, var(--ds-size-240));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.speakers-camera-preview-status,
.speakers-camera-alert {
  display: grid;
  min-height: var(--ds-size-72);
  align-items: center;
  gap: var(--ds-space-2);
  padding: var(--ds-space-4);
  color: var(--secondary-text-color);
  text-align: center;
}

.speakers-camera-alert {
  border-radius: var(--ds-radius-xl);
  background: var(--surface-color);
}

.speakers-camera-preview-error,
.speakers-camera-alert[role='alert'] {
  color: var(--danger-color);
}

.speakers-camera-volume-row {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2, var(--ds-space-2));
  padding: var(--spacing-2, var(--ds-space-2)) var(--spacing-3, var(--ds-space-3)) var(--spacing-3, var(--ds-space-3));
}

.speakers-camera-volume-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--type-secondary-size, var(--ds-text-md));
  color: var(--primary-text-color);
}

.speakers-camera-volume-value {
  color: var(--secondary-text-color);
}

.speakers-camera-volume-slider {
  width: 100%;
  accent-color: var(--primary-color);
}

@media (max-width: 560px) {
  .speakers-camera-settings {
    gap: var(--ds-space-2-5);
    padding: var(--ds-space-2-5) var(--ds-space-2) var(--ds-space-4);
  }

  .speakers-camera-settings .row-title-row {
    min-width: 0;
    gap: var(--ds-space-2);
  }

  .speakers-camera-settings .row-title-right-secondary {
    max-width: 48%;
  }
}
</style>
