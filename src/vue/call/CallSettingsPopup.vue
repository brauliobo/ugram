<script setup>import {computed, onBeforeUnmount, onMounted, reactive, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import useAppSettings from '@/vue/composables/useAppSettings';
import {getIconContent} from '@components/icon';
import {formatSystemTimestamp} from '@helpers/date';
import {toastNew} from '@components/toast';
import rootScope from '@lib/rootScope';
import {IS_NOISE_SUPPRESSION_SUPPORTED} from '@lib/calls/p2P/utils';
import CallCameraSection from '@/vue/call/CallCameraSection.vue';
import MicrophoneLevelMeter from '@/vue/call/MicrophoneLevelMeter.vue';
import {showCallDevicePicker} from '@/vue/call/callDevicePicker';
import {createCallSettingsController, createCallSettingsState} from '@components/call/callSettingsController';
import '@components/call/settingsPopup.scss';
import {showPickUser2Popup} from '@components/popups/pickUser';
import shareUrlToPeers from '@components/popups/shareUrl';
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
const groupCall = ref(isGroupCall.value ? props.options.instance.groupCall : undefined);
const titleDraft = ref(groupCall.value?.title || '');
const actionBusy = ref(false);
const invitedCount = ref(0);
const isRecording = computed(() => !!groupCall.value?.record_start_date);
const isScheduled = computed(() => !!groupCall.value?.schedule_date && !groupCall.value?.pFlags?.call_active);
const isScheduleSubscribed = computed(() => !!groupCall.value?.pFlags?.schedule_start_subscribed);
const canChangeMessagesEnabled = computed(() => !!groupCall.value?.pFlags?.can_change_messages_enabled);
const messagesEnabled = computed(() => !!groupCall.value?.pFlags?.messages_enabled);
const scheduleLabel = computed(() => {
    const date = Number(groupCall.value?.schedule_date || 0);
    if(!date) return '';
    return formatSystemTimestamp(date);
});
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
function onGroupCallUpdate(call) {
    if(!isGroupCall.value || String(call.id) !== String(props.options.instance.id)) return;
    groupCall.value = {...call, pFlags: {...call.pFlags}};
    if(document.activeElement?.dataset?.callTitle !== 'true') titleDraft.value = call.title || '';
}
async function inviteMembers() {
    if(!canManage.value || actionBusy.value) return;
    try {
        const userIds = await showPickUser2Popup({
            peerType: ['dialogs', 'contacts'],
            multiSelect: true,
            exceptSelf: true,
            titleLangKey: 'VoiceChat.Invite.InviteMembers',
            chatRightsActions: ['send_plain']
        });
        if(!userIds?.length) return;
        actionBusy.value = true;
        if(props.options.instance.e2e) {
            const call = props.options.instance.toInputGroupCall?.();
            if(!call) throw new Error('Conference call is not ready for invitations');
            const video = !!props.options.instance.isSharingVideo;
            await Promise.all(userIds.map((userId) => rootScope.managers.appCallsManager.inviteConferenceCallParticipant(call, userId, video)));
        }
        else {
            await rootScope.managers.appGroupCallsManager.inviteToGroupCall(props.options.instance.id, userIds);
        }
        invitedCount.value += userIds.length;
    }
    catch(error) {
        if(error) toastNew({langPackKey: 'Error.AnError'});
    }
    finally {
        actionBusy.value = false;
    }
}
async function saveTitle() {
    if(!canManage.value || actionBusy.value) return;
    const title = titleDraft.value.trim();
    if(!title || title === (groupCall.value?.title || '')) return;
    actionBusy.value = true;
    try {
        await rootScope.managers.appGroupCallsManager.editGroupCallTitle(props.options.instance.id, title);
    }
    catch(error) {
        toastNew({langPackKey: 'Error.AnError'});
    }
    finally {
        actionBusy.value = false;
    }
}
async function toggleRecording() {
    if(!canManage.value || actionBusy.value) return;
    actionBusy.value = true;
    try {
        const manager = rootScope.managers.appGroupCallsManager;
        if(isRecording.value) await manager.stopRecording(props.options.instance.id);
        else await manager.startRecording(props.options.instance.id, {recordVideo: false});
    }
    catch(error) {
        toastNew({langPackKey: 'Error.AnError'});
    }
    finally {
        actionBusy.value = false;
    }
}
async function toggleScheduleSubscription() {
    if(!isScheduled.value || actionBusy.value) return;
    actionBusy.value = true;
    try {
        await rootScope.managers.appGroupCallsManager.toggleGroupCallStartSubscription(props.options.instance.id, !isScheduleSubscribed.value);
    }
    catch(error) {
        toastNew({langPackKey: 'Error.AnError'});
    }
    finally {
        actionBusy.value = false;
    }
}
async function toggleMessages(enabled) {
    if(!canChangeMessagesEnabled.value || actionBusy.value) return;
    actionBusy.value = true;
    try {
        await rootScope.managers.appGroupCallsManager.toggleGroupCallSettings(props.options.instance.id, {messagesEnabled: enabled});
    }
    catch(error) {
        toastNew({langPackKey: 'Error.AnError'});
    }
    finally {
        actionBusy.value = false;
    }
}
async function startScheduledCall() {
    if(!canManage.value || !isScheduled.value || actionBusy.value) return;
    actionBusy.value = true;
    try {
        await rootScope.managers.appGroupCallsManager.startScheduledGroupCall(props.options.instance.id);
    }
    catch(error) {
        toastNew({langPackKey: 'Error.AnError'});
    }
    finally {
        actionBusy.value = false;
    }
}
async function shareInviteLink() {
    if(props.options.mode !== 'groupCall')
        return;
    const {instance} = props.options;
    const {appGroupCallsManager, appProfileManager} = rootScope.managers;
    let link;
    try {
        link = await appGroupCallsManager.exportGroupCallInvite(instance.id, true);
    }
    catch(error) {
        try {
            link = await appProfileManager.getChatInviteLink(instance.chatId);
        }
        catch(fallbackError) {
            console.error('share invite: both exports failed', error, fallbackError);
            toastNew({langPackKey: 'Error.AnError'});
            return;
        }
    }
    shareUrlToPeers({
        url: link,
        multiSelect: true,
        toastKey: 'InviteLinkSentSingle',
        toastKeyForMany: 'InviteLinkSentMany'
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
    if(isGroupCall.value) rootScope.addEventListener('group_call_update', onGroupCallUpdate);
});
onBeforeUnmount(() => {
    controller.dispose();
    rootScope.removeEventListener('group_call_update', onGroupCallUpdate);
});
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
            label.row.no-subtitle.hover-effect(v-if="canChangeMessagesEnabled" data-testid="call-settings-messages-enabled")
              .row-title-row.row-row
                .row-title {{ t('CallSettings.EnableMessages') }}
                .row-title.row-title-right
                  label.checkbox-field.checkbox-field-toggle
                    input.checkbox-field-input(
                      type="checkbox"
                      :checked="messagesEnabled"
                      :aria-label="t('CallSettings.EnableMessages')"
                      @change="toggleMessages(getChecked($event))"
                    )
                    .checkbox-toggle
                      .checkbox-toggle-circle

  .call-settings-popup-section(v-if="isGroupCall && canManage" data-testid="call-settings-management-section")
    .sidebar-left-section-container
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .call-settings-title-row
              input.call-settings-title-input(
                v-model="titleDraft"
                data-call-title="true"
                type="text"
                maxlength="64"
                :disabled="actionBusy"
                :placeholder="t('CallSettings.TitlePlaceholder')"
                :aria-label="t('CallSettings.Title')"
                @keyup.enter="saveTitle"
              )
              button.btn-primary.call-settings-title-save(
                type="button"
                :disabled="actionBusy || !titleDraft.trim() || titleDraft.trim() === (groupCall?.title || '')"
                @click="saveTitle"
              ) {{ t('CallSettings.Save') }}
            .call-settings-scheduled-panel(v-if="isScheduled" data-testid="call-settings-scheduled-panel")
              strong {{ t('CallSettings.Scheduled') }}
              span {{ scheduleLabel }}
              small {{ t(isScheduleSubscribed ? 'CallSettings.ScheduledSubscribed' : 'CallSettings.ScheduledNotSubscribed') }}
            button.row.row-with-icon.no-subtitle.row-clickable.hover-effect(
              type="button"
              data-testid="call-settings-recording"
              :disabled="actionBusy"
              @click="toggleRecording"
            )
              .row-title-row.row-row
                .row-title {{ t(isRecording ? 'CallSettings.StopRecording' : 'CallSettings.StartRecording') }}
              span.row-icon.tgico(aria-hidden="true") {{ getIconContent(isRecording ? 'stop' : 'radioon') }}
            button.row.row-with-icon.no-subtitle.row-clickable.hover-effect(
              v-if="isScheduled"
              type="button"
              data-testid="call-settings-schedule-subscription"
              :disabled="actionBusy"
              @click="toggleScheduleSubscription"
            )
              .row-title-row.row-row
                .row-title {{ t(isScheduleSubscribed ? 'CallSettings.UnsubscribeScheduled' : 'CallSettings.SubscribeScheduled') }}
              span.row-icon.tgico(aria-hidden="true") {{ getIconContent(isScheduleSubscribed ? 'mute' : 'unmute') }}
            button.row.row-with-icon.no-subtitle.row-clickable.hover-effect(
              v-if="isScheduled"
              type="button"
              data-testid="call-settings-start-scheduled"
              :disabled="actionBusy"
              @click="startScheduledCall"
            )
              .row-title-row.row-row
                .row-title {{ t('CallSettings.StartScheduled') }}
              span.row-icon.tgico(aria-hidden="true") {{ getIconContent('play') }}

  .call-settings-popup-section(v-if="isGroupCall && isScheduled && !canManage" data-testid="call-settings-scheduled-section")
    .sidebar-left-section-container
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .call-settings-scheduled-panel
              strong {{ t('CallSettings.Scheduled') }}
              span {{ scheduleLabel }}
              small {{ t(isScheduleSubscribed ? 'CallSettings.ScheduledSubscribed' : 'CallSettings.ScheduledNotSubscribed') }}
            button.row.row-with-icon.no-subtitle.row-clickable.hover-effect(
              type="button"
              data-testid="call-settings-schedule-subscription"
              :disabled="actionBusy"
              @click="toggleScheduleSubscription"
            )
              .row-title-row.row-row
                .row-title {{ t(isScheduleSubscribed ? 'CallSettings.UnsubscribeScheduled' : 'CallSettings.SubscribeScheduled') }}
              span.row-icon.tgico(aria-hidden="true") {{ getIconContent(isScheduleSubscribed ? 'mute' : 'unmute') }}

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
              :disabled="actionBusy"
              @click="shareInviteLink"
            )
              .row-title-row.row-row
                .row-title {{ t('CallSettings.ShareInviteLink') }}
              span.row-icon.tgico(aria-hidden="true") {{ getIconContent('forward') }}
            button.row.row-with-icon.no-subtitle.row-clickable.hover-effect(
              v-if="canManage"
              type="button"
              data-testid="call-settings-invite-members"
              :disabled="actionBusy"
              @click="inviteMembers"
            )
              .row-title-row.row-row
                .row-title {{ t('VoiceChat.Invite.InviteMembers') }}
              span.row-icon.tgico(aria-hidden="true") {{ getIconContent('add') }}
            p.call-settings-invite-summary(v-if="invitedCount") {{ t('VoiceChat.Invite.InvitedCount', [invitedCount]) }}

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

<style scoped>
.call-settings-title-row { display: flex; align-items: center; gap: var(--ds-space-2); padding: var(--ds-space-2); }
.call-settings-title-input { min-width: 0; flex: 1; padding: var(--ds-space-2) var(--ds-space-2-5); border: var(--ds-border); border-radius: var(--ds-radius-md); background: var(--surface-color); color: inherit; }
.call-settings-title-save { flex: 0 0 auto; }
.call-settings-scheduled-panel { display: flex; flex-direction: column; gap: var(--ds-space-0-5); margin: var(--ds-space-1) var(--ds-space-2) var(--ds-space-2); padding: var(--ds-space-2-5) var(--ds-space-3); border-radius: var(--ds-radius-md-lg); background: var(--ds-white-06); }
.call-settings-scheduled-panel span, .call-settings-scheduled-panel small, .call-settings-invite-summary { color: var(--secondary-text-color); font-size: var(--ds-text-base); }
.call-settings-invite-summary { margin: var(--ds-space-2); }
.call-settings-popup-section button:disabled { cursor: default; opacity: var(--ds-opacity-half); }
</style>
