<script setup>
import {onBeforeUnmount, ref} from 'vue';
import Select from '@/vue/common/inputs/Select.vue';
import {STORY_PRIVACY_OPTIONS} from '@components/stories/storyPrivacy';
import RtmpData from './RtmpData.vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';

const props = defineProps({
  story: Boolean,
  personal: Boolean,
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

const privacy = ref(props.personal ? 'contacts' : 'everyone');
const audiences = STORY_PRIVACY_OPTIONS.filter(item => item.value !== 'nobody')
.map(({value, label}) => ({value, label: t(label)}));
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
  Select(
    v-if="props.story && props.personal" :model-value="privacy" :options="audiences"
    :aria-label="t('Story.Privacy')" :disabled="loading" @update:model-value="privacy = $event"
  )
  button.rtmp-popup-button(
    type="button"
    :class="{'rtmp-popup-button_danger': active}"
    :disabled="loading"
    @click="onAction(privacy)"
  ) {{ active ? t('Rtmp.StreamPopup.EndLiveStream') : t('Rtmp.StreamPopup.StartStreaming') }}
</template>
