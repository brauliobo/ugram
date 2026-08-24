<script setup>var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {computed, onBeforeUnmount, onMounted, reactive, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import useAppSettings from '@/vue/composables/useAppSettings';
import {getIconContent} from '@components/icon';
import {toastNew} from '@components/toast';
import rootScope from '@lib/rootScope';
import {IS_NOISE_SUPPRESSION_SUPPORTED} from '@lib/calls/p2P/utils';
import CallCameraSection from '@/vue/call/CallCameraSection.vue';
import MicrophoneLevelMeter from '@/vue/call/MicrophoneLevelMeter.vue';
import {showCallDevicePicker} from '@/vue/call/callDevicePicker';
import {createCallSettingsController, createCallSettingsState} from '@components/call/callSettingsController';
import '@components/call/settingsPopup.scss';
const props = defineProps({
    options: {type: Object, required: true},
    onClose: {type: Function, required: true},
    settingsAdapter: {type: Object, required: false},
    eventSource: {type: Object, required: false},
    mediaDevices: {type: Object, required: false},
    toggleGroupCallSettings: {type: Function, required: false},
    showDevicePicker: {type: Function, required: false}
});
const {adapter: settingsAdapter, settings} = useAppSettings(props.settingsAdapter);
const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const state = reactive(createCallSettingsState(props.options, settings.value));
const languageVersion = ref(0);
const microphoneMeterOptions = reactive({
    deviceId: state.microphoneId || undefined
});
const controller = createCallSettingsController({
    options: props.options,
    state,
    settingsAdapter,
    eventSource: props.eventSource || rootScope,
    mediaDevices: props.mediaDevices,
    lifecycle,
    toggleGroupCallSettings: props.toggleGroupCallSettings || ((id, settings) => rootScope.managers.appGroupCallsManager.toggleGroupCallSettings(id, settings))
});
i18nAdapter.subscribe(() => {
    languageVersion.value += 1;
}, lifecycle);
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function getChecked(event) {
    return event.currentTarget.checked;
}
const isGroupCall = computed(() => props.options.mode === 'groupCall');
const canManage = computed(() => props.options.mode === 'groupCall' && props.options.canManage);
const speakerLabel = computed(() => controller.getDeviceLabel('audiooutput', state.speakerId, t('CallSettings.DeviceDefault')));
const microphoneLabel = computed(() => controller.getDeviceLabel('audioinput', state.microphoneId, t('CallSettings.DeviceDefault')));
function openSpeakerPicker() {
    showCallDevicePicker({
        kind: 'audiooutput',
        currentId: state.speakerId,
        titleLangKey: 'CallSettings.Speakers',
        onPick: (deviceId) => controller.setDevice('speaker', deviceId),
        onStaleCurrentId: () => controller.clearDevice('speaker')
    }, props.showDevicePicker);
}
function openMicrophonePicker() {
    showCallDevicePicker({
        kind: 'audioinput',
        currentId: state.microphoneId,
        titleLangKey: 'CallSettings.Microphone',
        onPick: (deviceId) => controller.setDevice('microphone', deviceId),
        onStaleCurrentId: () => controller.clearDevice('microphone')
    }, props.showDevicePicker);
}
function shareInviteLink() {
    return __awaiter(this, void 0, void 0, function* () {
        if(props.options.mode !== 'groupCall')
            return;
        const {instance} = props.options;
        const {appGroupCallsManager, appProfileManager} = rootScope.managers;
        let link;
        try {
            link = yield appGroupCallsManager.exportGroupCallInvite(instance.id, true);
        }
        catch(error) {
            try {
                link = yield appProfileManager.getChatInviteLink(instance.chatId);
            }
            catch(fallbackError) {
                console.error('share invite: both exports failed', error, fallbackError);
                toastNew({langPackKey: 'Error.AnError'});
                return;
            }
        }
        const {default: shareUrlToPeers} = yield import('@components/popups/shareUrl');
        shareUrlToPeers({
            url: link,
            multiSelect: true,
            toastKey: 'InviteLinkSentSingle',
            toastKeyForMany: 'InviteLinkSentMany'
        });
    });
}
function endCall() {
    if(props.options.mode === 'groupCall') {
        const {instance} = props.options;
        if(canManage.value) {
            props.onClose();
            void import('@components/confirmationPopup').then(({default: confirmationPopup}) => confirmationPopup({
                titleLangKey: 'VoiceChat.End.Title',
                descriptionLangKey: 'VoiceChat.End.Text',
                className: 'popup-end-video-chat',
                checkbox: {text: 'VoiceChat.End.Third'},
                button: {
                    langKey: 'VoiceChat.End.OK',
                    isDanger: true
                }
            })).then((discard) => {
                instance.hangUp(!!discard);
            }).catch(() => { });
        }
        else {
            instance.hangUp(false);
            props.onClose();
        }
        return;
    }
    props.options.instance.hangUp('phoneCallDiscardReasonHangup');
    props.onClose();
}
onMounted(() => {
    controller.start();
});
onBeforeUnmount(() => controller.dispose());
watch(() => state.microphoneId, (deviceId) => {
    microphoneMeterOptions.deviceId = deviceId || undefined;
});
watch(settings, (nextSettings) => controller.syncSettings(nextSettings));
</script>

<template lang="pug">
div.call-settings-popup-content(data-testid="call-settings-popup" :data-mode="isGroupCall ? 'group' : 'p2p'")
  .call-settings-popup-section(v-if="isGroupCall && canManage" data-testid="call-settings-join-muted-section")
    .sidebar-left-section-container
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            label.row.no-subtitle.hover-effect(data-testid="call-settings-join-muted")
              .row-title-row.row-row
                .row-title {{ t('CallSettings.MuteNewParticipants') }}
                .row-title.row-title-right
                  label.checkbox-field.checkbox-field-toggle
                    input.checkbox-field-input(
                      type="checkbox"
                      :checked="state.joinMuted"
                      :aria-label="t('CallSettings.MuteNewParticipants')"
                      @change="controller.toggleJoinMuted(getChecked($event))"
                    )
                    .checkbox-toggle
                      .checkbox-toggle-circle

  .call-settings-popup-section(data-testid="call-settings-devices-section")
    .sidebar-left-section-container
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            button.row.row-with-icon.no-subtitle.row-clickable.hover-effect(
              type="button"
              data-testid="call-settings-speakers"
              @click="openSpeakerPicker"
            )
              .row-title-row.row-row
                .row-title {{ t('CallSettings.Speakers') }}
                .row-title.row-title-right.row-title-right-secondary {{ speakerLabel }}
              span.row-icon.tgico(aria-hidden="true") {{ getIconContent('speaker') }}
            button.row.row-with-icon.no-subtitle.row-clickable.hover-effect(
              type="button"
              data-testid="call-settings-microphone"
              @click="openMicrophonePicker"
            )
              .row-title-row.row-row
                .row-title {{ t('CallSettings.Microphone') }}
                .row-title.row-title-right.row-title-right-secondary {{ microphoneLabel }}
              span.row-icon.tgico(aria-hidden="true") {{ getIconContent('microphone') }}
            .call-settings-popup-meter-wrap(data-testid="call-settings-microphone-meter")
              MicrophoneLevelMeter(:options="microphoneMeterOptions")
            label.row.no-subtitle.hover-effect(v-if="IS_NOISE_SUPPRESSION_SUPPORTED" data-testid="call-settings-noise-suppression")
              .row-title-row.row-row
                .row-title {{ t('CallSettings.NoiseSuppression') }}
                .row-title.row-title-right
                  label.checkbox-field.checkbox-field-toggle
                    input.checkbox-field-input(
                      type="checkbox"
                      :checked="state.noiseSuppression"
                      :aria-label="t('CallSettings.NoiseSuppression')"
                      @change="controller.toggleNoiseSuppression(getChecked($event))"
                    )
                    .checkbox-toggle
                      .checkbox-toggle-circle

  CallCameraSection(
    :settings-adapter="settingsAdapter"
    :media-devices="mediaDevices"
    :show-device-picker="showDevicePicker"
  )

  .call-settings-popup-section(v-if="isGroupCall" data-testid="call-settings-invite-section")
    .sidebar-left-section-container
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            button.row.row-with-icon.no-subtitle.row-clickable.hover-effect(
              type="button"
              data-testid="call-settings-share-invite"
              @click="shareInviteLink"
            )
              .row-title-row.row-row
                .row-title {{ t('CallSettings.ShareInviteLink') }}
              span.row-icon.tgico(aria-hidden="true") {{ getIconContent('forward') }}

  .call-settings-popup-section(data-testid="call-settings-end-section")
    .sidebar-left-section-container
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            button.row.row-with-icon.no-subtitle.row-clickable.hover-danger-effect(
              type="button"
              data-testid="call-settings-end"
              @click="endCall"
            )
              .row-title-row.row-row
                .row-title.danger {{ t(isGroupCall ? 'CallSettings.EndVideoChat' : 'CallSettings.EndCall') }}
              span.row-icon.tgico.danger(aria-hidden="true") {{ getIconContent('stop') }}
</template>
