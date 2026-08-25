<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import styles from './webAppPreparedMessage.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const message = computed(() => props.popupProps.message || {});
const result = computed(() => message.value.result || {});
const preparedContent = computed(() => result.value.send_message || {});
const closeIcon = getIconContent('close');

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const previewText = computed(() => preparedContent.value.message || result.value.title || result.value.description || '');
const mediaType = computed(() => result.value.type || '');

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="web-app-prepared-message-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
    h2 {{ t('BotSharePreparedMessageTitle') }}
  section(:class="styles.body")
    div(:class="styles.preview")
      div(:class="styles.previewBadge") {{ mediaType || 'Message' }}
      p(v-if="previewText" :class="styles.previewText") {{ previewText }}
      p(v-else class="muted" :class="styles.previewText") {{ t('BotSharePreparedMessageText', [props.popupProps.botId]) }}
    p(:class="styles.description") {{ t('BotSharePreparedMessageText', [props.popupProps.botId]) }}
  footer(:class="styles.footer")
    button.btn-secondary(type="button" @click="props.popupProps.onCancel()") {{ t('Cancel') }}
    button.btn-primary(type="button" data-testid="prepared-message-share" @click="props.popupProps.onShare()") {{ t('ShareFile') }}
</template>
