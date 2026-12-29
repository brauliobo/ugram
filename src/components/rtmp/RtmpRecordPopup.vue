<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import imgRecordAudio from '@components/rtmp/assets/recordAudio.svg';
import imgVideoVertical from '@components/rtmp/assets/videoVertical.svg';
import imgVideoHorizontal from '@components/rtmp/assets/videoHorizontal.svg';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import DsIcon from '@/vue/common/DsIcon.vue';
import StandardCheckbox from '@/vue/common/StandardCheckbox.vue';

const TITLE_MAX_LENGTH = 40;
const props = defineProps({
  onSubmit: {type: Function, required: true}
});
const name = ref('');
const recordVideo = ref(false);
const videoHorizontal = ref(true);
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
i18n.subscribe(() => {}, lifecycle);
const canSubmit = computed(() => name.value.length <= TITLE_MAX_LENGTH);

function t(key) {
  return i18n.t(key);
}

function submit() {
  if(!canSubmit.value) return;
  props.onSubmit({
    name: name.value,
    recordVideo: recordVideo.value,
    videoHorizontal: videoHorizontal.value
  });
}

onBeforeUnmount(() => lifecycle.dispose());
</script>

<template lang="pug">
.rtmp-record-popup-content
  .rtmp-record-popup-config
    label.rtmp-record-popup-config-name
      span.rtmp-record-popup-config-label {{ t('Rtmp.RecordPopup.RecordingTitle') }}
      input(
        v-model="name"
        type="text"
        :maxlength="TITLE_MAX_LENGTH"
        autocomplete="off"
      )
    .rtmp-record-popup-config-text
      | {{ t('Rtmp.RecordPopup.RecordingQuestion') }}
      br
      br
      | {{ t('Rtmp.RecordPopup.RecordingHint') }}
    StandardCheckbox.rtmp-record-popup-video-toggle(
      variant="toggle"
      :align-right="true"
      v-model="recordVideo"
    )
      span {{ t('Rtmp.RecordPopup.AlsoRecordVideo') }}
      DsIcon(name="videocamera" size="md")
  .rtmp-record-popup-preview
    .rtmp-record-popup-preview-wrap(v-if="!recordVideo")
      img.rtmp-record-popup-preview-img.rtmp-record-popup-preview-img_audio(
        :src="imgRecordAudio"
        :alt="t('Rtmp.RecordPopup.RecordAudio')"
      )
      .rtmp-record-popup-preview-title {{ t('Rtmp.RecordPopup.RecordAudioHint') }}
    .rtmp-record-popup-preview-wrap(v-else)
      .rtmp-record-popup-preview-images
        button.rtmp-record-popup-preview-choice(
          type="button"
          :class="{'rtmp-record-popup-preview-img_active': videoHorizontal}"
          @click="videoHorizontal = true"
        )
          img.rtmp-record-popup-preview-img.rtmp-record-popup-preview-img_videoH(
            :src="imgVideoHorizontal"
            :alt="t('Rtmp.RecordPopup.Horizontal')"
          )
        button.rtmp-record-popup-preview-choice(
          type="button"
          :class="{'rtmp-record-popup-preview-img_active': !videoHorizontal}"
          @click="videoHorizontal = false"
        )
          img.rtmp-record-popup-preview-img.rtmp-record-popup-preview-img_videoV(
            :src="imgVideoVertical"
            :alt="t('Rtmp.RecordPopup.Vertical')"
          )
      .rtmp-record-popup-preview-title {{ t('Rtmp.RecordPopup.RecordVideoHint') }}
  button.rtmp-record-popup-button(
    type="button"
    :disabled="!canSubmit"
    @click="submit"
  ) {{ t('Rtmp.RecordPopup.ButtonRecord') }}
</template>
