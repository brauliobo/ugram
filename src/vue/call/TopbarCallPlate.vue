<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import StackedCallAvatars from '@/vue/call/StackedCallAvatars.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  middleware: {type: [Function, Object], required: true},
  onOpen: {type: Function, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref(props.controller.getSnapshot());
const unsubscribe = props.controller.subscribe((next) => snapshot.value = next);
const classes = computed(() => ({
  [`is-${snapshot.value.kind}`]: !!snapshot.value.kind,
  [`is-${snapshot.value.state}`]: !!snapshot.value.state,
  'is-rtmp': snapshot.value.kind === 'rtmp'
}));

function t(key, args) {
  languageVersion.value;
  return key ? i18n.t(key, args) : '';
}

i18n.subscribe(() => languageVersion.value++, lifecycle);
onBeforeUnmount(() => {
  unsubscribe();
  lifecycle.dispose();
});
</script>

<template lang="pug">
.pinned-container-wrapper.pinned-call-wrapper(:class="classes" @click="onOpen")
  button.topbar-call-side-btn.topbar-call-mic-btn(
    v-if="snapshot.muted !== undefined"
    type="button"
    :aria-label="t(snapshot.muted ? 'VoipUnmute' : 'Call.Mute')"
    @click.stop="controller.toggleMute"
  )
    span.tgico(aria-hidden="true") {{ getIconContent(snapshot.muted ? 'microphone_crossed_filled' : 'microphone_filled') }}
  .topbar-call-center
    StackedCallAvatars(:middleware="middleware" :peer-ids="snapshot.avatarPeers" :size="16")
    .topbar-call-text
      .topbar-call-title {{ snapshot.title }}
      .topbar-call-status.call-description-duration(v-if="snapshot.duration") {{ snapshot.duration }}
      .topbar-call-status(v-else) {{ t(snapshot.statusKey, snapshot.statusArgs) }}
    .topbar-call-extra(v-if="snapshot.live") {{ t('Rtmp.MediaViewer.Live') }}
  button.topbar-call-side-btn.topbar-call-end-btn.btn-icon(
    type="button"
    :class="{endcall: snapshot.kind !== 'rtmp'}"
    :aria-label="t(snapshot.kind === 'rtmp' ? 'Close' : 'Call.End')"
    @click.stop="controller.end"
  )
    span.tgico(aria-hidden="true") {{ getIconContent(snapshot.kind === 'rtmp' ? 'close' : 'endcall_filled') }}
</template>
