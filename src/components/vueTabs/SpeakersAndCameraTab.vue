<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch} from 'vue';
import {createComponent} from 'solid-js';
import {render as renderSolid} from 'solid-js/web';
import type {Authorization} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import MicrophoneLevelMeter from '@components/call/microphoneLevelMeter';
import showOutputDevicePopup from '@components/rtmp/outputDevicePopup';
import applyDeviceToActiveCall from '@lib/calls/applyDeviceToActiveCall';
import acquireStream, {type StreamAcquisition} from '@lib/calls/helpers/acquireStream';
import getVideoConstraints from '@lib/calls/helpers/getVideoConstraints';
import shouldMirrorVideoTrack from '@lib/calls/helpers/shouldMirrorVideoTrack';
import {
  createSpeakersCameraState,
  getDeviceLabel,
  getDeviceSettingKey,
  readAcceptCalls,
  setAcceptCalls,
  setDeviceId,
  updateAuthorizationAcceptCalls,
  type SpeakersCameraDeviceKind
} from '@components/vueTabs/speakersAndCameraModel';
import {
  createAdapterLifecycle,
  createAppSettingsAdapter,
  createI18nAdapter,
  createManagerAccess
} from '@/vue/adapters';

import '@components/call/settingsPopup.scss';

const lifecycle = createAdapterLifecycle();
const settingsAdapter = createAppSettingsAdapter();
const i18nAdapter = createI18nAdapter();
const managerAccess = createManagerAccess();
const accountManager = managerAccess.get('appAccountManager');
const settings = shallowRef(settingsAdapter.getSnapshot());
const state = reactive(createSpeakersCameraState(settings.value));
const devices = ref<MediaDeviceInfo[]>([]);
const currentAuth = ref<Authorization.authorization>();
const authLoading = ref(true);
const languageVersion = ref(0);
const previewStream = shallowRef<MediaStream>();
const previewError = ref<string>();
const videoElement = ref<HTMLVideoElement>();
const microphoneMeterHost = ref<HTMLDivElement>();
let cameraAcquisition: StreamAcquisition | undefined;
let unmountMicrophoneMeter: (() => void) | undefined;
let cameraStarted = false;

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function syncSettings(nextSettings: typeof settings.value) {
  settings.value = nextSettings;
  state.speakerId = nextSettings.callDevices?.speakerId || '';
  state.microphoneId = nextSettings.callDevices?.microphoneId || '';
  state.cameraId = nextSettings.callDevices?.cameraId || '';
}

settingsAdapter.subscribe(({settings: nextSettings}) => {
  syncSettings(nextSettings);
}, lifecycle);

i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

const speakerLabel = computed(() => getDeviceLabel(
  'audiooutput',
  state.speakerId,
  devices.value,
  t('CallSettings.DeviceDefault')
));

const microphoneLabel = computed(() => getDeviceLabel(
  'audioinput',
  state.microphoneId,
  devices.value,
  t('CallSettings.DeviceDefault')
));

const cameraLabel = computed(() => getDeviceLabel(
  'videoinput',
  state.cameraId,
  devices.value,
  t('CallSettings.DeviceDefault')
));

const isMirrored = computed(() => shouldMirrorVideoTrack(
  previewStream.value?.getVideoTracks()[0]
));

function refreshDevices() {
  const mediaDevices = navigator.mediaDevices;
  if(!mediaDevices?.enumerateDevices) {
    devices.value = [];
    return;
  }

  void mediaDevices.enumerateDevices()
  .then((nextDevices) => {
    if(!lifecycle.disposed) devices.value = nextDevices;
  })
  .catch(() => {
    if(!lifecycle.disposed) devices.value = [];
  });
}

async function persistDevice(kind: SpeakersCameraDeviceKind, deviceId: string) {
  Object.assign(state, setDeviceId(state, kind, deviceId));
  applyDeviceToActiveCall(kind, deviceId);

  try {
    await settingsAdapter.setPath([
      'callDevices',
      getDeviceSettingKey(kind)
    ], deviceId);
    if(!lifecycle.disposed) syncSettings(settingsAdapter.getSnapshot());
  } catch(error) {
    console.error('Failed to persist call device preference', error);
  }
}

function openDevicePicker(kind: SpeakersCameraDeviceKind) {
  const config = {
    speaker: {
      mediaKind: 'audiooutput' as const,
      titleLangKey: 'CallSettings.Speakers' as const
    },
    microphone: {
      mediaKind: 'audioinput' as const,
      titleLangKey: 'CallSettings.Microphone' as const
    },
    camera: {
      mediaKind: 'videoinput' as const,
      titleLangKey: 'CallSettings.Camera' as const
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

async function loadCurrentAuthorization() {
  try {
    const result = await accountManager.getAuthorizations();
    const current = result.authorizations.find((authorization) => authorization.pFlags?.current);
    if(lifecycle.disposed) return;

    currentAuth.value = current;
    Object.assign(state, setAcceptCalls(state, readAcceptCalls(current?.pFlags)));
  } catch(error) {
    if(!lifecycle.disposed) console.error('Failed to load current authorization', error);
  } finally {
    if(!lifecycle.disposed) authLoading.value = false;
  }
}

async function toggleAcceptCalls(acceptCalls: boolean) {
  const authorization = currentAuth.value;
  if(!authorization) return;

  const previous = authorization;
  Object.assign(state, setAcceptCalls(state, acceptCalls));
  currentAuth.value = updateAuthorizationAcceptCalls(authorization, acceptCalls);

  try {
    await accountManager.changeAuthorizationSettings(
      authorization.hash,
      {callRequestsDisabled: !acceptCalls}
    );
  } catch(error) {
    if(lifecycle.disposed) return;

    currentAuth.value = previous;
    Object.assign(state, setAcceptCalls(state, readAcceptCalls(previous.pFlags)));
    console.error('Failed to change accept-calls setting', error);
  }
}

function getChecked(event: Event) {
  return (event.currentTarget as HTMLInputElement).checked;
}

function stopCameraPreview() {
  cameraAcquisition?.dispose();
  cameraAcquisition = undefined;
  previewStream.value = undefined;
  if(videoElement.value) videoElement.value.srcObject = null;
}

async function startCameraPreview() {
  stopCameraPreview();
  previewError.value = undefined;

  const acquisition = cameraAcquisition = acquireStream({
    video: getVideoConstraints(state.cameraId)
  });

  try {
    const stream = await acquisition.promise;
    if(!stream || lifecycle.disposed) return;

    previewStream.value = stream;
  } catch(error) {
    if(!lifecycle.disposed) {
      previewError.value = error instanceof Error ? error.message : String(error);
    }
  }
}

function mountMicrophoneMeter() {
  // The meter still serves the in-call Solid popup, so keep it behind an
  // explicitly owned host until that shared leaf is migrated as well.
  unmountMicrophoneMeter?.();
  unmountMicrophoneMeter = undefined;
  if(!microphoneMeterHost.value) return;

  const deviceId = state.microphoneId || undefined;
  unmountMicrophoneMeter = renderSolid(
    () => createComponent(MicrophoneLevelMeter, {deviceId}),
    microphoneMeterHost.value
  );
}

watch(() => state.microphoneId, () => {
  if(microphoneMeterHost.value) mountMicrophoneMeter();
});

watch(() => state.cameraId, () => {
  if(cameraStarted) void startCameraPreview();
});

watch(previewStream, (stream) => {
  if(videoElement.value) videoElement.value.srcObject = stream || null;
});

onMounted(() => {
  const mediaDevices = navigator.mediaDevices;
  refreshDevices();
  mediaDevices?.addEventListener?.('devicechange', refreshDevices);
  mountMicrophoneMeter();
  cameraStarted = true;
  void startCameraPreview();
  void loadCurrentAuthorization();
});

onBeforeUnmount(() => {
  cameraStarted = false;
  navigator.mediaDevices?.removeEventListener?.('devicechange', refreshDevices);
  stopCameraPreview();
  unmountMicrophoneMeter?.();
  unmountMicrophoneMeter = undefined;
  lifecycle.dispose();
});
</script>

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
