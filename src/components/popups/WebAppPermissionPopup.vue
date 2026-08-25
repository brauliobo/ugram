<script setup vapor>
import {computed, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import styles from './webAppPermissionPopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const kind = computed(() => props.popupProps.kind);
const isEmoji = computed(() => kind.value === 'emoji');
const title = computed(() => {
  languageVersion.value;
  return isEmoji.value ? i18n.t(props.popupProps.sticker ? 'BotSetEmojiStatusTitle' : 'BotSetEmojiStatusOffline') : i18n.t('BotLocationAccessText', [String(props.popupProps.botId)]);
});
const description = computed(() => {
  languageVersion.value;
  if(isEmoji.value) {
    return props.popupProps.sticker ? i18n.t(props.popupProps.period ? 'BotSetEmojiStatusTextFor' : 'BotSetEmojiStatusText', [String(props.popupProps.botId)]) : i18n.t('BotSetEmojiStatusOffline', [String(props.popupProps.botId)]);
  }
  return i18n.t('BotLocationAccessText', [String(props.popupProps.botId), String(props.popupProps.botId)]);
});
const allowLabel = computed(() => {
  languageVersion.value;
  return i18n.t(isEmoji.value && props.popupProps.sticker ? 'Confirm' : 'Allow');
});
const declineLabel = computed(() => {
  languageVersion.value;
  return i18n.t(isEmoji.value && props.popupProps.sticker ? 'Cancel' : 'Decline');
});
const emojiText = computed(() => props.popupProps.sticker || 'emoji');
const locationIcon = getIconContent('location');
const nextIcon = getIconContent('next');

function finish(value) {
  props.controller.finish(value);
}
</script>

<template lang="pug">
div(:class="[styles.popup, 'web-app-' + kind + '-permission']")
  div(:class="styles.content")
    div(:class="styles.graph" v-if="!isEmoji")
      div(:class="styles.avatar") {{ String(props.popupProps.myId || 'Me').slice(0, 2) }}
      span.tgico(:class="styles.locationIcon" aria-hidden="true") {{ locationIcon }}
      span.tgico(:class="styles.next" aria-hidden="true") {{ nextIcon }}
      div(:class="styles.avatar") {{ String(props.popupProps.botId || 'Bot').slice(0, 2) }}
    div(:class="styles.emoji" v-if="isEmoji") {{ emojiText }}
    h2(:class="styles.title") {{ title }}
    p(:class="styles.description") {{ description }}
  div(:class="styles.actions")
    button.btn-primary(type="button" data-testid="web-app-permission-allow" @click="finish(true)") {{ allowLabel }}
    button.btn-transparent(type="button" data-testid="web-app-permission-decline" @click="finish(false)") {{ declineLabel }}
</template>
