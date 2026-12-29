<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {toastNew} from '@components/toast';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import CallAvatar from '@/vue/call/CallAvatar.vue';
import GroupCallChat from '@/vue/call/GroupCallChat.vue';
import {createGroupCallController} from '@components/groupCall/controller';
import {GROUP_CALL_MICROPHONE_BUTTON_STATE} from '@components/groupCall/model';
import rootScope from '@lib/rootScope';
import IS_SCREEN_SHARING_SUPPORTED from '@environment/screenSharingSupport';

const props = defineProps({
  avatarControllerFactory: {type: Function, required: false},
  instance: {type: Object, required: true},
  managers: {type: Object, required: true},
  middleware: {type: [Function, Object], required: true},
  onClose: {type: Function, required: true},
  onLeave: {type: Function, required: true},
  onOpenSettings: {type: Function, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const surface = ref();
const snapshot = ref();
const canManage = ref(false);
const canBan = ref(false);
const moderationBusy = ref(new Set());
const messagesEnabled = ref(!!props.instance.groupCall?.pFlags?.messages_enabled);
const controller = createGroupCallController({
  eventSource: rootScope,
  instance: props.instance,
  managers: props.managers,
  onChange(next) {
    snapshot.value = next;
    void nextTick(syncVideos);
    if(next.closed) props.onClose();
  }
});
snapshot.value = {...controller.getSnapshot()};
const media = computed(() => snapshot.value.participants.flatMap((participant) => participant.videos.map((entry) => ({...entry, participant}))));

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function syncVideos() {
  if(!surface.value) return;
  for(const host of surface.value.querySelectorAll('[data-call-source]')) {
    const entry = media.value.find((item) => String(item.source) === host.dataset.callSource);
    if(!entry) continue;
    entry.video.classList.add('group-call-participant-video', 'call-video');
    if(entry.video.parentElement !== host) host.prepend(entry.video);
  }
}

function micIcon() {
  switch(snapshot.value.micState) {
    case GROUP_CALL_MICROPHONE_BUTTON_STATE.HAND:
      return 'hand';
    case GROUP_CALL_MICROPHONE_BUTTON_STATE.UNMUTED:
      return 'microphone_filled';
    default:
      return 'microphone_crossed_filled';
  }
}

function isUserParticipant(participant) {
  return !!participant.peerId?.isUser?.();
}

async function toggleParticipantMute(participant) {
  if(!canManage.value || participant.self) return;
  const nextMuted = participant.mutedState === 'unmuted';
  const apiParticipant = await props.instance.getParticipantByPeerId(participant.peerId);
  if(apiParticipant) await props.instance.changeUserMuted(participant.peerId, nextMuted);
}

async function removeParticipant(participant, block = false) {
  if(!canManage.value || participant.self || props.instance.e2e || !props.instance.chatId) return;
  const peerId = getPeerId(participant.peerId);
  if(block && (!canBan.value || !peerId.isUser?.())) return;
  const key = String(peerId);
  if(moderationBusy.value.has(key)) return;
  const nextBusy = new Set(moderationBusy.value);
  nextBusy.add(key);
  moderationBusy.value = nextBusy;
  try {
    const {default: confirmationPopup} = await import('@components/confirmationPopup');
    const peerTitle = await getPeerTitle({
      managers: props.managers,
      peerId,
      plainText: true,
      useManagers: true
    });
    const descriptionLangKey = props.instance.chatId.isChannel?.()
      ? 'VoiceChat.RemovePeer.Confirm.Channel'
      : 'VoiceChat.RemovePeer.Confirm';
    await confirmationPopup({
      titleLangKey: block ? 'VoiceChat.BlockPeer' : 'VoiceChat.RemovePeer',
      descriptionLangKey,
      descriptionLangArgs: [peerTitle],
      button: {langKey: block ? 'VoiceChat.BlockPeer' : 'VoiceChat.RemovePeer', isDanger: true}
    });
    if(block) await props.managers.appUsersManager.toggleBlock(peerId, true);
    await props.managers.appChatsManager.kickFromChat(props.instance.chatId, peerId);
  }
  catch(error) {
    if(error) toastNew({langPackKey: 'Error.AnError'});
  }
  finally {
    const current = new Set(moderationBusy.value);
    current.delete(key);
    moderationBusy.value = current;
  }
}

function onGroupCallUpdate(call) {
  if(String(call.id) !== String(props.instance.id)) return;
  messagesEnabled.value = !!call.pFlags?.messages_enabled;
}

onMounted(() => {
  i18n.subscribe(() => languageVersion.value++, lifecycle);
  controller.start();
  rootScope.addEventListener('group_call_update', onGroupCallUpdate);
  const hasRights = props.managers.appChatsManager?.hasRights;
  if(hasRights && props.instance.chatId !== undefined) {
    void Promise.all([
      hasRights(props.instance.chatId, 'manage_call'),
      hasRights(props.instance.chatId, 'ban_users')
    ])
      .then(([manage, ban]) => {
        canManage.value = !!manage;
        canBan.value = !!ban;
      })
      .catch(() => {
        canManage.value = false;
        canBan.value = false;
      });
  }
});

onBeforeUnmount(() => {
  controller.dispose();
  lifecycle.dispose();
  rootScope.removeEventListener('group_call_update', onGroupCallUpdate);
});
</script>

<template lang="pug">
.group-call-native(ref="surface" data-testid="group-call-popup" :data-mic-state="snapshot.micState")
  header.group-call-native__header
    .group-call-native__heading
      h2 {{ snapshot.title }}
      p(role="status" aria-live="polite") {{ snapshot.connecting ? t('VoiceChat.Status.Connecting') : t('VoiceChat.Status.Members', [snapshot.participantCount]) }}
    .group-call-native__fingerprint(v-if="snapshot.fingerprint.length" aria-label="Encryption fingerprint")
      span(v-for="emoji in snapshot.fingerprint" :key="emoji") {{ emoji }}
    button.btn-icon(type="button" :aria-label="t('CallSettings.Title')" @click="onOpenSettings")
      span.tgico(aria-hidden="true") {{ getIconContent('settings_filled') }}
  main.group-call-native__body
    section.group-call-native__stage(v-if="media.length" :data-count="media.length" aria-label="Call videos")
      button.group-call-participant-video-container(
        v-for="entry in media"
        :key="`${entry.participant.peerId}:${entry.type}`"
        type="button"
        :class="{'is-pinned': snapshot.pinnedSource === entry.source}"
        :data-call-source="String(entry.source)"
        :aria-label="entry.participant.title || t('VoiceChat.Status.You')"
        @click="controller.pin(entry.source)"
      )
        .group-call-participant-video-info
          span {{ entry.participant.title || t('VoiceChat.Status.You') }}
          span.tgico(v-if="snapshot.pinnedSource === entry.source" aria-hidden="true") {{ getIconContent('pin') }}
    section.group-call-native__participants(aria-label="Participants")
      article.group-call-participant(v-for="participant in snapshot.participants" :key="participant.peerId" :data-peer-id="participant.peerId")
        CallAvatar(:controller-factory="avatarControllerFactory" :middleware="middleware" :peer-id="participant.peerId" :size="48")
        .group-call-participant__copy
          strong {{ participant.title || (participant.self ? t('VoiceChat.Status.You') : String(participant.peerId)) }}
          span(:class="`is-${participant.mutedState}`") {{ participant.about || t(participant.statusKey) }}
        span.tgico.group-call-participant__state(aria-hidden="true") {{ getIconContent(participant.mutedState === 'unmuted' ? 'microphone_filled' : 'microphone_crossed_filled') }}
        button.btn-icon.group-call-participant__moderate(v-if="canManage && !participant.self" type="button" :aria-label="t(participant.mutedState === 'unmuted' ? 'VoiceChat.MutePeer' : 'VoiceChat.UnmutePeer')" @click="toggleParticipantMute(participant)")
          span.tgico(aria-hidden="true") {{ getIconContent(participant.mutedState === 'unmuted' ? 'microphone_crossed' : 'microphone_filled') }}
        button.btn-icon.group-call-participant__moderate(v-if="canManage && !participant.self && !instance.e2e" type="button" :disabled="moderationBusy.has(String(participant.peerId))" :aria-label="t('VoiceChat.RemovePeer')" @click="removeParticipant(participant)")
          span.tgico(aria-hidden="true") {{ getIconContent('delete') }}
        button.btn-icon.group-call-participant__moderate.group-call-participant__block(v-if="canBan && !participant.self && !instance.e2e && isUserParticipant(participant)" type="button" :disabled="moderationBusy.has(String(participant.peerId))" :aria-label="t('VoiceChat.BlockPeer')" @click="removeParticipant(participant, true)")
          span.tgico(aria-hidden="true") {{ getIconContent('blocked') }}
      GroupCallChat(v-if="instance.e2e || messagesEnabled" :instance="instance" :managers="managers")
  footer.group-call-buttons(aria-label="Call controls")
    button.group-call-button(type="button" :class="{active: snapshot.videoSharing}" :aria-pressed="snapshot.videoSharing" :aria-label="t('Call.Camera')" @click="controller.toggleVideo")
      span.tgico(aria-hidden="true") {{ getIconContent('videocamera_filled') }}
    button.group-call-button(v-if="IS_SCREEN_SHARING_SUPPORTED" type="button" :class="{active: snapshot.screenSharing}" :aria-pressed="snapshot.screenSharing" :aria-label="t('Call.Screen')" @click="controller.toggleScreen")
      span.tgico(aria-hidden="true") {{ getIconContent('sharescreen_filled') }}
    button.group-call-button.group-call-microphone-button(type="button" :aria-label="t(snapshot.micState === 'unmuted' ? 'Call.Mute' : 'VoipUnmute')" @click="controller.toggleMute")
      span.tgico(aria-hidden="true") {{ getIconContent(micIcon()) }}
    button.group-call-button(type="button" :aria-label="t('CallSettings.Title')" @click="onOpenSettings")
      span.tgico(aria-hidden="true") {{ getIconContent('settings_filled') }}
    button.group-call-button.group-call-button-red(type="button" :aria-label="t('VoiceChat.Leave')" @click="onLeave")
      span.tgico(aria-hidden="true") {{ getIconContent('close') }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.group-call-native {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  width: 100%;
  height: 100%;
  color: var(--ds-color-white);
  background: var(--surface-color, var(--ds-viewer-surface-call));
}

.group-call-native__header,
.group-call-buttons {
  display: flex;
  align-items: center;
  gap: var(--ds-space-3);
  padding: var(--ds-space-3) var(--ds-space-4);
}

.group-call-native__heading {
  min-width: 0;
  flex: 1;
}

.group-call-native__heading h2,
.group-call-native__heading p {
  overflow: hidden;
  margin: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.group-call-native__heading h2 { font-size: var(--ds-text-xl); }
.group-call-native__heading p { color: var(--secondary-text-color); font-size: var(--ds-text-md); }
.group-call-native__fingerprint { display: flex; gap: var(--ds-space-0-5); }
.group-call-native__body { display: grid; grid-template-columns: minmax(0, 1fr) var(--ds-size-280); min-height: 0; }
.group-call-native__stage { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--ds-space-1); padding: var(--ds-space-1); min-height: 0; }
.group-call-native__stage[data-count="1"] { grid-template-columns: 1fr; }
.group-call-participant-video-container { position: relative; min-height: var(--ds-size-160); overflow: hidden; border: 0; border-radius: var(--ds-radius-lg); background: var(--ds-viewer-bg-call); color: var(--ds-color-white); }
.group-call-participant-video-info { position: absolute; z-index: 2; inset: auto var(--ds-space-2) var(--ds-space-2); display: flex; justify-content: space-between; padding: var(--ds-space-1-5) var(--ds-space-2); border-radius: var(--ds-radius-md); background: var(--ds-black-48); }
.group-call-native__participants { overflow: auto; padding: var(--ds-space-2); }
.group-call-participant { display: flex; align-items: center; gap: var(--ds-space-3); min-height: var(--ds-space-16); padding: var(--ds-space-2); border-radius: var(--ds-radius-lg); }
.group-call-participant__copy { display: flex; min-width: 0; flex: 1; flex-direction: column; }
.group-call-participant__copy strong,
.group-call-participant__copy span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.group-call-participant__copy span { color: var(--secondary-text-color); font-size: var(--ds-text-md); }
.group-call-participant__copy .is-unmuted { color: var(--primary-color); }
.group-call-buttons { justify-content: center; }
.group-call-participant__moderate { color: var(--secondary-text-color); }
.group-call-participant__block { color: var(--danger-color); }
.group-call-button { display: grid; width: var(--ds-space-14); height: var(--ds-space-14); place-items: center; border: 0; border-radius: var(--ds-radius-round); background: var(--ds-white-14); color: var(--ds-color-white); font-size: var(--ds-text-3xl); }
.group-call-button.active { background: var(--ds-color-white); color: var(--ds-color-gray-950); }
.group-call-button-red { background: var(--danger-color); }

@media (max-width: bp.$floating-sidebar-max) {
  .group-call-native__body { grid-template-columns: 1fr; }
  .group-call-native__stage { min-height: var(--ds-pct-45); }
  .group-call-native__participants { border-top: var(--ds-border-width-hairline) solid var(--ds-white-08); }
  .group-call-native__header,
  .group-call-buttons { padding-inline: var(--ds-space-2-5); }
  .group-call-buttons { gap: var(--ds-space-2); }
  .group-call-button { width: var(--ds-space-12); height: var(--ds-space-12); }
}
</style>
