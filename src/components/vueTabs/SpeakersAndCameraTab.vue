<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import { mountVue } from '@/vue';
import MicrophoneLevelMeter from '@/vue/call/MicrophoneLevelMeter.vue';
import showOutputDevicePopup from '@components/rtmp/outputDevicePopup';
import applyDeviceToActiveCall from '@lib/calls/applyDeviceToActiveCall';
import acquireStream from '@lib/calls/helpers/acquireStream';
import getVideoConstraints from '@lib/calls/helpers/getVideoConstraints';
import shouldMirrorVideoTrack from '@lib/calls/helpers/shouldMirrorVideoTrack';
import { createSpeakersCameraState, getDeviceLabel, getDeviceSettingKey, readAcceptCalls, setAcceptCalls, setDeviceId, updateAuthorizationAcceptCalls } from '@components/vueTabs/speakersAndCameraModel';
import { createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, createManagerAccess } from '@/vue/adapters';
import '@components/call/settingsPopup.scss';
const lifecycle = createAdapterLifecycle();
const settingsAdapter = createAppSettingsAdapter();
const i18nAdapter = createI18nAdapter();
const managerAccess = createManagerAccess();
const accountManager = managerAccess.get('appAccountManager');
const settings = shallowRef(settingsAdapter.getSnapshot());
const state = reactive(createSpeakersCameraState(settings.value));
const devices = ref([]);
const currentAuth = ref();
const authLoading = ref(true);
const languageVersion = ref(0);
const previewStream = shallowRef();
const previewError = ref();
const videoElement = ref();
const microphoneMeterHost = ref();
const microphoneMeterOptions = reactive({ deviceId: undefined });
let cameraAcquisition;
let microphoneMeterMount;
let cameraStarted = false;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function syncSettings(nextSettings) {
    var _a, _b, _c;
    settings.value = nextSettings;
    state.speakerId = ((_a = nextSettings.callDevices) === null || _a === void 0 ? void 0 : _a.speakerId) || '';
    state.microphoneId = ((_b = nextSettings.callDevices) === null || _b === void 0 ? void 0 : _b.microphoneId) || '';
    state.cameraId = ((_c = nextSettings.callDevices) === null || _c === void 0 ? void 0 : _c.cameraId) || '';
}
settingsAdapter.subscribe(({ settings: nextSettings }) => {
    syncSettings(nextSettings);
}, lifecycle);
i18nAdapter.subscribe(() => {
    languageVersion.value += 1;
}, lifecycle);
const speakerLabel = computed(() => getDeviceLabel('audiooutput', state.speakerId, devices.value, t('CallSettings.DeviceDefault')));
const microphoneLabel = computed(() => getDeviceLabel('audioinput', state.microphoneId, devices.value, t('CallSettings.DeviceDefault')));
const cameraLabel = computed(() => getDeviceLabel('videoinput', state.cameraId, devices.value, t('CallSettings.DeviceDefault')));
const isMirrored = computed(() => {
    var _a;
    return shouldMirrorVideoTrack((_a = previewStream.value) === null || _a === void 0 ? void 0 : _a.getVideoTracks()[0]);
});
function refreshDevices() {
    const mediaDevices = navigator.mediaDevices;
    if (!(mediaDevices === null || mediaDevices === void 0 ? void 0 : mediaDevices.enumerateDevices)) {
        devices.value = [];
        return;
    }
    void mediaDevices.enumerateDevices()
        .then((nextDevices) => {
        if (!lifecycle.disposed)
            devices.value = nextDevices;
    })
        .catch(() => {
        if (!lifecycle.disposed)
            devices.value = [];
    });
}
function persistDevice(kind, deviceId) {
    return __awaiter(this, void 0, void 0, function* () {
        Object.assign(state, setDeviceId(state, kind, deviceId));
        applyDeviceToActiveCall(kind, deviceId);
        try {
            yield settingsAdapter.setPath([
                'callDevices',
                getDeviceSettingKey(kind)
            ], deviceId);
            if (!lifecycle.disposed)
                syncSettings(settingsAdapter.getSnapshot());
        }
        catch (error) {
            console.error('Failed to persist call device preference', error);
        }
    });
}
function openDevicePicker(kind) {
    const config = {
        speaker: {
            mediaKind: 'audiooutput',
            titleLangKey: 'CallSettings.Speakers'
        },
        microphone: {
            mediaKind: 'audioinput',
            titleLangKey: 'CallSettings.Microphone'
        },
        camera: {
            mediaKind: 'videoinput',
            titleLangKey: 'CallSettings.Camera'
        }
    }[kind];
    const key = getDeviceSettingKey(kind);
    showOutputDevicePopup({
        kind: config.mediaKind,
        currentId: state[key],
        titleLangKey: config.titleLangKey,
        onPick: (deviceId) => {
            void persistDevice(kind, deviceId);
        },
        onStaleCurrentId: () => {
            void persistDevice(kind, '');
        }
    });
}
function loadCurrentAuthorization() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            const result = yield accountManager.getAuthorizations();
            const current = result.authorizations.find((authorization) => { var _a; return (_a = authorization.pFlags) === null || _a === void 0 ? void 0 : _a.current; });
            if (lifecycle.disposed)
                return;
            currentAuth.value = current;
            Object.assign(state, setAcceptCalls(state, readAcceptCalls(current === null || current === void 0 ? void 0 : current.pFlags)));
        }
        catch (error) {
            if (!lifecycle.disposed)
                console.error('Failed to load current authorization', error);
        }
        finally {
            if (!lifecycle.disposed)
                authLoading.value = false;
        }
    });
}
function toggleAcceptCalls(acceptCalls) {
    return __awaiter(this, void 0, void 0, function* () {
        const authorization = currentAuth.value;
        if (!authorization)
            return;
        const previous = authorization;
        Object.assign(state, setAcceptCalls(state, acceptCalls));
        currentAuth.value = updateAuthorizationAcceptCalls(authorization, acceptCalls);
        try {
            yield accountManager.changeAuthorizationSettings(authorization.hash, { callRequestsDisabled: !acceptCalls });
        }
        catch (error) {
            if (lifecycle.disposed)
                return;
            currentAuth.value = previous;
            Object.assign(state, setAcceptCalls(state, readAcceptCalls(previous.pFlags)));
            console.error('Failed to change accept-calls setting', error);
        }
    });
}
function getChecked(event) {
    return event.currentTarget.checked;
}
function stopCameraPreview() {
    cameraAcquisition === null || cameraAcquisition === void 0 ? void 0 : cameraAcquisition.dispose();
    cameraAcquisition = undefined;
    previewStream.value = undefined;
    if (videoElement.value)
        videoElement.value.srcObject = null;
}
function startCameraPreview() {
    return __awaiter(this, void 0, void 0, function* () {
        stopCameraPreview();
        previewError.value = undefined;
        const acquisition = cameraAcquisition = acquireStream({
            video: getVideoConstraints(state.cameraId)
        });
        try {
            const stream = yield acquisition.promise;
            if (!stream || lifecycle.disposed)
                return;
            previewStream.value = stream;
        }
        catch (error) {
            if (!lifecycle.disposed) {
                previewError.value = error instanceof Error ? error.message : String(error);
            }
        }
    });
}
function mountMicrophoneMeter() {
    if (!microphoneMeterHost.value)
        return;
    microphoneMeterOptions.deviceId = state.microphoneId || undefined;
    microphoneMeterMount = mountVue({
        component: MicrophoneLevelMeter,
        target: microphoneMeterHost.value,
        props: { options: microphoneMeterOptions }
    });
}
watch(() => state.microphoneId, () => {
    microphoneMeterOptions.deviceId = state.microphoneId || undefined;
});
watch(() => state.cameraId, () => {
    if (cameraStarted)
        void startCameraPreview();
});
watch(previewStream, (stream) => {
    if (videoElement.value)
        videoElement.value.srcObject = stream || null;
});
onMounted(() => {
    var _a;
    const mediaDevices = navigator.mediaDevices;
    refreshDevices();
    (_a = mediaDevices === null || mediaDevices === void 0 ? void 0 : mediaDevices.addEventListener) === null || _a === void 0 ? void 0 : _a.call(mediaDevices, 'devicechange', refreshDevices);
    mountMicrophoneMeter();
    cameraStarted = true;
    void startCameraPreview();
    void loadCurrentAuthorization();
});
onBeforeUnmount(() => {
    var _a, _b;
    cameraStarted = false;
    (_b = (_a = navigator.mediaDevices) === null || _a === void 0 ? void 0 : _a.removeEventListener) === null || _b === void 0 ? void 0 : _b.call(_a, 'devicechange', refreshDevices);
    stopCameraPreview();
    microphoneMeterMount === null || microphoneMeterMount === void 0 ? void 0 : microphoneMeterMount.unmount();
    microphoneMeterMount = undefined;
    lifecycle.dispose();
});</script>

<template lang="pug">
div.speakers-camera-settings(data-testid="speakers-camera-settings" :aria-busy="authLoading")
  .sidebar-left-section-container(data-testid="speakers-camera-output-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('CallSettings.OutputSection') }}
          button.row.no-subtitle.row-clickable.hover-effect(
            type="button"
            data-testid="speakers-camera-output"
            @click="openDevicePicker('speaker')"
          )
            .row-title-row.row-row
              .row-title {{ t('CallSettings.OutputDevice') }}
              .row-title.row-title-right.row-title-right-secondary {{ speakerLabel }}

  .sidebar-left-section-container(data-testid="speakers-camera-input-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('CallSettings.InputSection') }}
          button.row.no-subtitle.row-clickable.hover-effect(
            type="button"
            data-testid="speakers-camera-microphone"
            @click="openDevicePicker('microphone')"
          )
            .row-title-row.row-row
              .row-title {{ t('CallSettings.InputDevice') }}
              .row-title.row-title-right.row-title-right-secondary {{ microphoneLabel }}
          .speakers-and-camera-meter-wrap(ref="microphoneMeterHost" data-testid="speakers-camera-meter")

  .sidebar-left-section-container(data-testid="speakers-camera-camera-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('CallSettings.CameraSection') }}
          button.row.no-subtitle.row-clickable.hover-effect(
            type="button"
            data-testid="speakers-camera-camera"
            @click="openDevicePicker('camera')"
          )
            .row-title-row.row-row
              .row-title {{ t('CallSettings.Camera') }}
              .row-title.row-title-right.row-title-right-secondary {{ cameraLabel }}
          .speakers-and-camera-preview(v-if="!previewError" data-testid="speakers-camera-preview")
            video.speakers-and-camera-preview-video(
              ref="videoElement"
              :class="{'call-video-mirror': isMirrored}"
              autoplay
              playsinline
              muted
            )

  .sidebar-left-section-container(v-if="currentAuth" data-testid="speakers-camera-accept-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          label.row.no-subtitle.hover-effect
            .row-title-row.row-row
              .row-title {{ t('CallSettings.AcceptCalls') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    data-testid="speakers-camera-accept-calls"
                    :checked="state.acceptCalls"
                    :aria-label="t('CallSettings.AcceptCalls')"
                    @change="toggleAcceptCalls(getChecked($event))"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('CallSettings.AcceptCalls.Caption') }}
</template>
