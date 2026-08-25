<script setup vapor>import {computed, onBeforeUnmount, onMounted, reactive, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import useAppSettings from '@/vue/composables/useAppSettings';
import applyDeviceToActiveCall from '@lib/calls/applyDeviceToActiveCall';
import {createCallCameraSectionController, createCallCameraSectionState} from '@components/call/callCameraSectionController';
import shouldMirrorVideoTrack from '@lib/calls/helpers/shouldMirrorVideoTrack';
import {showCallDevicePicker} from '@/vue/call/callDevicePicker';
import '@components/call/settingsPopup.scss';
const props = defineProps({
    settingsAdapter: {type: Object, required: false},
    mediaDevices: {type: Object, required: false},
    applyDeviceToActiveCall: {type: null, required: false},
    showDevicePicker: {type: Function, required: false}
});
const {adapter: settingsAdapter, settings} = useAppSettings(props.settingsAdapter);
const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const state = reactive(createCallCameraSectionState(settings.value));
const languageVersion = ref(0);
const videoElement = ref();
const controller = createCallCameraSectionController({
    state,
    settingsAdapter,
    mediaDevices: props.mediaDevices,
    lifecycle,
    applyDeviceToActiveCall: props.applyDeviceToActiveCall
});
i18nAdapter.subscribe(() => {
    languageVersion.value += 1;
}, lifecycle);
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
const cameraLabel = computed(() => controller.getDeviceLabel(t('CallSettings.DeviceDefault')));
const isMirrored = computed(() => {
    var _a;
    return shouldMirrorVideoTrack((_a = state.previewStream) === null || _a === void 0 ? void 0 : _a.getVideoTracks()[0]);
});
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
    if(videoElement.value)
        videoElement.value.srcObject = null;
});
watch(() => state.previewStream, (stream) => {
    if(videoElement.value)
        videoElement.value.srcObject = stream || null;
}, {immediate: true});
watch(settings, (nextSettings) => controller.syncSettings(nextSettings));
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
