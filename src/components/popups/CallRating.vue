<script setup>
import {ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';
import Textarea from '@/vue/common/inputs/Textarea.vue';

const props = defineProps({video: Boolean, onChange: {type: Function, required: true}});
const {t} = createI18nAdapter();
const rating = ref(0);
const comment = ref('');
const selected = ref({});
const reasons = {
  echo:             'VoipFeedbackEcho',
  noise:            'VoipFeedbackNoise',
  interruptions:    'VoipFeedbackInterruptions',
  distorted_speech: 'VoipFeedbackDistortedSpeech',
  silent_local:     'VoipFeedbackSilentLocal',
  silent_remote:    'VoipFeedbackSilentRemote',
  dropped:          'VoipFeedbackDropped'
};
if(props.video) {
  reasons.distorted_video = 'VoipFeedbackDistortedVideo';
  reasons.pixelated_video = 'VoipFeedbackPixelatedVideo';
}

function update() {
  props.onChange({
    rating: rating.value,
    comment: rating.value < 5 ? comment.value.trim() : '',
    reasons: rating.value < 4 ? Object.keys(reasons).filter((key) => selected.value[key]) : []
  });
}
</script>

<template lang="pug">
Stack(gap="md")
  Stack(direction="row" justify="center" gap="xs")
    Button(
      v-for="score in 5"
      :key="score"
      :variant="score <= rating ? 'primary' : 'secondary'"
      :aria-label="score + ' / 5'"
      :aria-pressed="score === rating"
      @click="rating = score; update()"
    ) ★
  Stack(v-if="rating && rating < 4" gap="xs")
    Checkbox(
      v-for="(label, key) in reasons"
      :key="key"
      :label="t(label)"
      :model-value="selected[key]"
      @update:model-value="selected[key] = $event; update()"
    )
  Textarea(
    v-if="rating && rating < 5"
    :label="t('VoipFeedbackCommentHint')"
    :model-value="comment"
    maxlength="500"
    @update:model-value="comment = $event; update()"
  )
</template>
