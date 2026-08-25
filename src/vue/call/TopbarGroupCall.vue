<script setup vapor>
import {onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import StackedCallAvatars from '@/vue/call/StackedCallAvatars.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  middleware: {type: [Function, Object], required: true},
  onJoin: {type: Function, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref(props.controller.getSnapshot());
const unsubscribe = props.controller.subscribe((next) => snapshot.value = next);
i18n.subscribe(() => languageVersion.value++, lifecycle);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

onBeforeUnmount(() => {
  unsubscribe();
  lifecycle.dispose();
});
</script>

<template lang="pug">
.pinned-container-wrapper.pinned-group-call-wrapper
  .pinned-group-call-side
    button.btn-icon.primary.disable-hover(type="button" :aria-label="t('PeerInfo.Action.VoiceChat')" @click="onJoin")
      span.tgico(aria-hidden="true") {{ getIconContent('videochat') }}
    .pinned-group-call-content
      .pinned-group-call-title.primary.text-bold.text-overflow-no-wrap {{ snapshot.title || t('PeerInfo.Action.VoiceChat') }}
      .pinned-group-call-subtitle.secondary.text-overflow-no-wrap {{ t('VoiceChat.Status.Members', [snapshot.participantsCount]) }}
  StackedCallAvatars(:middleware="middleware" :peer-ids="snapshot.participantPeerIds" :size="36")
  .pinned-group-call-side.is-end
    button.pinned-container-action-button.pinned-group-call-action-button.text-overflow-no-wrap(type="button" @click="onJoin") {{ t('VoiceChat.Topbar.Join') }}
</template>
