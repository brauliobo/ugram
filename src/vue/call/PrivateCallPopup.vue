<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import {createPrivateCallController} from '@components/call/privateCallController';
import CallAvatar from '@/vue/call/CallAvatar.vue';
import rootScope from '@lib/rootScope';
import IS_SCREEN_SHARING_SUPPORTED from '@environment/screenSharingSupport';

const props = defineProps({
  instance: {type: Object, required: true},
  middleware: {type: [Function, Object], required: true},
  onClose: {type: Function, required: true},
  onOpenSettings: {type: Function, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref();
const inputVideo = ref();
const outputVideo = ref();
const controller = createPrivateCallController({
  instance: props.instance,
  onChange: (next) => {
    snapshot.value = next;
    void nextTick(syncVideos);
    if(next.closed) props.onClose();
  }
});
snapshot.value = {...controller.getSnapshot()};
const peerId = props.instance.interlocutorUserId.toPeerId();
const title = ref('');
const status = computed(() => snapshot.value.connected ? snapshot.value.duration : t(snapshot.value.statusKey));
const hasVideo = computed(() => !!(snapshot.value.videos.input || snapshot.value.videos.output));

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function syncVideo(host, video) {
  if(!host) return;
  if(video && video.parentElement !== host) {
    video.classList.add('call-video');
    host.replaceChildren(video);
  }
  else if(!video) host.replaceChildren();
}

function syncVideos() {
  syncVideo(inputVideo.value, snapshot.value.videos.input);
  syncVideo(outputVideo.value, snapshot.value.videos.output);
}

async function loadTitle() {
  const user = await rootScope.managers.appUsersManager.getUser(props.instance.interlocutorUserId);
  title.value = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username || String(peerId);
}

onMounted(() => {
  i18n.subscribe(() => languageVersion.value++, lifecycle);
  controller.start();
  void loadTitle();
});

onBeforeUnmount(() => {
  controller.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
.call.call-native-surface(:class="{'no-video': !hasVideo, 'two-button-rows': snapshot.incoming}" data-testid="private-call-popup")
  .call-native-header
    .call-emojis(aria-label="Encryption fingerprint")
      span(v-for="(emoji, index) in snapshot.fingerprint" :key="`${index}-${emoji}`") {{ emoji }}
    button.btn-icon(type="button" :aria-label="t('CallSettings.Title')" @click="onOpenSettings")
      span.tgico(aria-hidden="true") {{ getIconContent('settings_filled') }}
  .call-info
    .call-avatar
      CallAvatar(:middleware="middleware" :peer-id="peerId" :size="136")
    .call-title {{ title }}
    .call-subtitle(role="status" aria-live="polite") {{ status }}
  .call-video-container(v-if="snapshot.videos.output" ref="outputVideo")
  .call-video-container.small(v-if="snapshot.videos.input" ref="inputVideo")
  .call-party-states(v-if="snapshot.outputMuted")
    .call-party-state.is-visible.forwards {{ t('VoipUserMicrophoneIsOff', [title]) }}
  .call-buttons.is-first
    .call-button-container
      button.call-button(type="button" :class="{active: snapshot.videoSharing}" :aria-pressed="snapshot.videoSharing" @click="controller.toggleVideo")
        span.tgico(aria-hidden="true") {{ getIconContent('videocamera_filled') }}
      .call-button-text {{ t('Call.Camera') }}
    .call-button-container(v-if="IS_SCREEN_SHARING_SUPPORTED")
      button.call-button(type="button" :class="{active: snapshot.screenSharing}" :aria-pressed="snapshot.screenSharing" @click="controller.toggleScreen")
        span.tgico(aria-hidden="true") {{ getIconContent('sharescreen_filled') }}
      .call-button-text {{ t('Call.Screen') }}
    .call-button-container
      button.call-button(type="button" :class="{active: snapshot.muted}" :aria-pressed="snapshot.muted" @click="controller.toggleMute")
        span.tgico(aria-hidden="true") {{ getIconContent(snapshot.muted ? 'microphone_crossed_filled' : 'microphone_filled') }}
      .call-button-text {{ t(snapshot.muted ? 'VoipUnmute' : 'Call.Mute') }}
  .call-buttons.is-second
    .call-button-container
      button.call-button.call-button-red(type="button" :aria-label="t(snapshot.incoming ? 'Call.Decline' : 'Call.End')" @click="controller.end")
        span.tgico(aria-hidden="true") {{ getIconContent('endcall_filled') }}
      .call-button-text {{ t(snapshot.incoming ? 'Call.Decline' : 'Call.End') }}
    .call-button-container(v-if="snapshot.incoming")
      button.call-button.call-button-green(type="button" :aria-label="t('Call.Accept')" @click="controller.accept")
        span.tgico(aria-hidden="true") {{ getIconContent('phone_filled') }}
      .call-button-text {{ t('Call.Accept') }}
</template>

<style scoped>
.call-native-surface {
  position: absolute;
  inset: 0;
}

.call-native-header {
  position: absolute;
  inset: var(--ds-space-2) var(--ds-space-2) auto;
  z-index: 3;
  display: flex;
  justify-content: flex-end;
}
</style>
