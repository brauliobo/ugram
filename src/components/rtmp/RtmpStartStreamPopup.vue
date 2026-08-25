<script setup vapor>
import {onBeforeUnmount} from 'vue';
import RtmpData from './RtmpData.vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';

const props = defineProps({
  url: {type: String, required: true},
  streamKey: {type: String, required: true},
  loading: {type: Boolean, default: false},
  active: {type: Boolean, default: false},
  onRevoke: {type: Function, required: false},
  onAction: {type: Function, required: true}
});
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
i18n.subscribe(() => {}, lifecycle);

function t(key) {
  return i18n.t(key);
}

onBeforeUnmount(() => lifecycle.dispose());
</script>

<template lang="pug">
.rtmp-popup-content
  .rtmp-popup-text {{ t('Rtmp.StreamPopup.Description') }}
  RtmpData(
    :url="url"
    :stream-key="streamKey"
    :loading="loading"
    :show-revoke="active"
    :on-revoke="onRevoke"
  )
  .rtmp-popup-text(v-if="!active") {{ t('Rtmp.StreamPopup.Hint') }}
  button.rtmp-popup-button(
    type="button"
    :class="{'rtmp-popup-button_danger': active}"
    :disabled="loading"
    @click="onAction()"
  ) {{ active ? t('Rtmp.StreamPopup.EndLiveStream') : t('Rtmp.StreamPopup.StartStreaming') }}
</template>
