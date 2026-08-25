<script setup vapor>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {createManagerAccess, createI18nAdapter} from '@/vue/adapters';
import {toastNew} from '@components/toast';
import {createAdminStreamController} from './adminStreamModel';
import RtmpData from './RtmpData.vue';
import '@components/rtmp/adminStreamPopup.scss';

const props = defineProps({
  peerId: {type: Object, required: true},
  managers: {type: Object, required: false}
});
const managers = props.managers || {
  appGroupCallsManager: createManagerAccess().get('appGroupCallsManager')
};
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref({url: '', streamKey: '', isLoading: true, error: undefined});
const controller = createAdminStreamController({
  peerId: props.peerId,
  managers,
  onError: () => toastNew({langPackKey: 'Error.AnError'})
});
let unsubscribe;

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

onMounted(() => {
  unsubscribe = controller.subscribe((nextSnapshot) => {
    snapshot.value = nextSnapshot;
  });
  void controller.load();
});

onBeforeUnmount(() => {
  unsubscribe?.();
  controller.dispose();
});
</script>

<template lang="pug">
.rtmp-player-empty(data-testid="rtmp-admin-stream")
  .rtmp-player-empty-text
    .rtmp-player-empty-header
      svg.rtmp-player-empty-loader(xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true")
        path(d="M9.83591 16.9562C14.23 16.4944 17.4177 12.5579 16.9559 8.16382C16.494 3.76974 12.5575 0.582034 8.16345 1.04387C3.76938 1.50571 0.58167 5.4422 1.04351 9.83627" stroke="white" stroke-width="2" stroke-linecap="round")
      .rtmp-player-empty-title {{ t('Rtmp.MediaViewer.Failed.Title') }}
    .rtmp-player-empty-text-inner {{ t('Rtmp.MediaViewer.Failed.Description') }}
    RtmpData(:url="snapshot.url" :stream-key="snapshot.streamKey" :loading="snapshot.isLoading" contrast)
</template>
