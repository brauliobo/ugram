<script setup>
import {computed, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsStack from '@/vue/common/DsStack.vue';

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

function finish(value) {
  props.controller.finish(value);
}
</script>

<template lang="pug">
DsPopupLayout.web-app-permission-popup(
  :class="'web-app-' + kind + '-permission'"
  :scrollable="false"
  centered
  gap="lg"
)
  DsStack.web-app-permission-content(align="center" gap="md")
    DsStack.web-app-permission-graph(v-if="!isEmoji" direction="row" align="center" gap="md")
      .web-app-permission-avatar {{ String(props.popupProps.myId || 'Me').slice(0, 2) }}
      DsIcon.web-app-permission-location(name="location" size="lg" accent)
      DsIcon(name="next" size="lg" muted)
      .web-app-permission-avatar {{ String(props.popupProps.botId || 'Bot').slice(0, 2) }}
    .web-app-permission-emoji(v-if="isEmoji") {{ emojiText }}
    h2.web-app-permission-title {{ title }}
    p.web-app-permission-description {{ description }}
  template(#footer="")
    DsStack(gap="sm" full-width)
      DsButton(
        variant="primary"
        size="lg"
        full-width
        test-id="web-app-permission-allow"
        @click="finish(true)"
      ) {{ allowLabel }}
      DsButton(
        variant="ghost"
        size="lg"
        full-width
        test-id="web-app-permission-decline"
        @click="finish(false)"
      ) {{ declineLabel }}
</template>

<style scoped>
.web-app-permission-popup {
  min-width: min(var(--ds-size-384), calc(100vw - var(--ds-space-8)));
  padding: var(--ds-space-6);
}

.web-app-permission-content {
  text-align: center;
}

.web-app-permission-avatar {
  display: grid;
  place-items: center;
  width: var(--ds-space-16);
  height: var(--ds-space-16);
  border-radius: var(--ds-radius-round);
  background: var(--primary-color);
  color: var(--ds-color-white);
  font-size: var(--ds-text-xl-lg);
  font-weight: var(--ds-weight-semibold);
}

.web-app-permission-location {
  margin-inline-end: calc(var(--ds-space-8) * -1);
}

.web-app-permission-emoji {
  display: grid;
  place-items: center;
  width: var(--ds-size-96);
  height: var(--ds-size-96);
  border-radius: var(--ds-radius-3xl);
  background: var(--surface-color);
  font-size: var(--ds-text-5xl);
}

.web-app-permission-title {
  margin: 0;
  font-size: var(--type-heading-size);
}

.web-app-permission-description {
  max-width: var(--ds-size-420);
  margin: 0;
  color: var(--secondary-text-color);
  line-height: var(--ds-leading-ratio-normal);
}
</style>
