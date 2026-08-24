<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, reactive, ref, watch} from 'vue';
import type {AppSettingsAdapter} from '@/vue/adapters';
import {
  createAdapterLifecycle,
  createAppSettingsAdapter,
  createI18nAdapter
} from '@/vue/adapters';
import applyDeviceToActiveCall from '@lib/calls/applyDeviceToActiveCall';
import {
  createCallCameraSectionController,
  createCallCameraSectionState,
  type CallCameraSectionController,
  type CallCameraSectionMediaDevices
} from '@components/call/callCameraSectionController';
import type {LangPackKey} from '@lib/langPack';
import shouldMirrorVideoTrack from '@lib/calls/helpers/shouldMirrorVideoTrack';
import {showCallDevicePicker, type CallDevicePicker} from '@/vue/call/callDevicePicker';

import '@components/call/settingsPopup.scss';

const props = defineProps<{
  settingsAdapter?: AppSettingsAdapter,
  mediaDevices?: CallCameraSectionMediaDevices,
  applyDeviceToActiveCall?: typeof applyDeviceToActiveCall,
  showDevicePicker?: CallDevicePicker
}>();

const settingsAdapter = props.settingsAdapter || createAppSettingsAdapter();
const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const state = reactive(createCallCameraSectionState(settingsAdapter.getSnapshot()));
const languageVersion = ref(0);
const videoElement = ref<HTMLVideoElement>();

const controller: CallCameraSectionController = createCallCameraSectionController({
  state,
  settingsAdapter,
  mediaDevices: props.mediaDevices,
  lifecycle,
  applyDeviceToActiveCall: props.applyDeviceToActiveCall
});

i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const cameraLabel = computed(() => controller.getDeviceLabel(t('CallSettings.DeviceDefault')));
const isMirrored = computed(() => shouldMirrorVideoTrack(
  state.previewStream?.getVideoTracks()[0]
));

function openCameraPicker() {
  showCallDevicePicker({
    kind: 'videoinput',
    currentId: state.cameraId,
    titleLangKey: 'CallSettings.Camera',
    onPick: (deviceId) => controller.setCamera(deviceId),
    onStaleCurrentId: () => controller.clearCamera()
  }, props.showDevicePicker);
}

onMounted(() => {
  controller.start();
});

onBeforeUnmount(() => {
  controller.dispose();
  if(videoElement.value) videoElement.value.srcObject = null;
});

watch(() => state.previewStream, (stream) => {
  if(videoElement.value) videoElement.value.srcObject = stream || null;
}, {immediate: true});
</script>

<template lang="pug">
div.call-camera-section(data-testid="call-camera-section")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('CallSettings.CameraSection') }}
          button.row.no-subtitle.row-clickable.hover-effect(
            type="button"
            data-testid="call-settings-camera"
            @click="openCameraPicker"
          )
            .row-title-row.row-row
              .row-title {{ t('CallSettings.Camera') }}
              .row-title.row-title-right.row-title-right-secondary {{ cameraLabel }}
          .speakers-and-camera-preview(v-if="!state.previewError" data-testid="call-settings-camera-preview")
            video.speakers-and-camera-preview-video(
              ref="videoElement"
              :class="{'call-video-mirror': isMirrored}"
              autoplay
              playsinline
              muted
            )
</template>
