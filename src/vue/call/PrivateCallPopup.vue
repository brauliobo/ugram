<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {createPrivateCallController} from '@components/call/privateCallController';
import Avatar from '@/vue/common/display/Avatar.vue';
import Icon from '@/vue/common/display/Icon.vue';
import {runCallAction} from '@components/call/runCallAction';
import IS_SCREEN_SHARING_SUPPORTED from '@environment/screenSharingSupport';
import backend from '@backend';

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
  const user = await backend.peers.get(props.instance.interlocutorUserId.toPeerId(false));
  if(!user) {
    title.value = String(peerId);
    return;
  }
  title.value = [backend.model.peer.firstName(user), backend.model.peer.lastName(user)].filter(Boolean).join(' ') || user.username || String(peerId);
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
    button.btn-icon.call-native-close(type="button" :aria-label="t('Close')" @click="onClose")
      Icon(name="close" size="lg")
    .call-emojis(v-if="snapshot.fingerprint?.length" aria-label="Encryption fingerprint")
      span(v-for="(emoji, index) in snapshot.fingerprint" :key="`${index}-${emoji}`") {{ emoji }}
    button.btn-icon(type="button" :aria-label="t('CallSettings.Title')" @click="onOpenSettings")
      Icon(name="settings_filled" size="lg")
  .call-info
    .call-avatar
      Avatar.call-avatar-native(:fit-container="true" :middleware="middleware" :peer-id="peerId" :size="136" :with-video="true")
    .call-title {{ title }}
    .call-subtitle(role="status" aria-live="polite") {{ status }}
  .call-video-container(v-if="snapshot.videos.output" ref="outputVideo")
  .call-video-container.small(v-if="snapshot.videos.input" ref="inputVideo")
  .call-party-states(v-if="snapshot.outputMuted")
    .call-party-state.is-visible.forwards {{ t('VoipUserMicrophoneIsOff', [title]) }}
  .call-controls-dock
    .call-buttons.is-first
      .call-button-container
        button.call-button(type="button" :class="{active: snapshot.videoSharing}" :aria-pressed="snapshot.videoSharing" @click="runCallAction(controller.toggleVideo)")
          Icon(name="videocamera_filled" size="lg")
        .call-button-text {{ t('Call.Camera') }}
      .call-button-container(v-if="IS_SCREEN_SHARING_SUPPORTED")
        button.call-button(type="button" :class="{active: snapshot.screenSharing}" :aria-pressed="snapshot.screenSharing" @click="runCallAction(controller.toggleScreen)")
          Icon(name="sharescreen_filled" size="lg")
        .call-button-text {{ t('Call.Screen') }}
      .call-button-container
        button.call-button(type="button" :class="{active: snapshot.muted}" :aria-pressed="snapshot.muted" @click="runCallAction(controller.toggleMute)")
          Icon(:name="snapshot.muted ? 'microphone_crossed_filled' : 'microphone_filled'" size="lg")
        .call-button-text {{ t(snapshot.muted ? 'VoipUnmute' : 'Call.Mute') }}
      .call-button-container(v-if="!snapshot.incoming")
        button.call-button.call-button-red(type="button" :aria-label="t('Call.End')" @click="controller.end")
          Icon(name="endcall_filled" size="lg")
        .call-button-text {{ t('Call.End') }}
    .call-buttons.is-second(v-if="snapshot.incoming")
      .call-button-container
        button.call-button.call-button-red(type="button" :aria-label="t('Call.Decline')" @click="controller.end")
          Icon(name="endcall_filled" size="lg")
        .call-button-text {{ t('Call.Decline') }}
      .call-button-container
        button.call-button.call-button-green(type="button" :aria-label="t('Call.Accept')" @click="controller.accept")
          Icon(name="phone_filled" size="lg")
        .call-button-text {{ t('Call.Accept') }}
</template>

<style scoped>
.call-native-surface {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
}

.call-native-header {
  position: absolute;
  inset: var(--ds-space-2) var(--ds-space-2) auto;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: var(--ds-space-10);
}

.call-native-header .btn-icon {
  color: var(--ds-color-white);
}
</style>
