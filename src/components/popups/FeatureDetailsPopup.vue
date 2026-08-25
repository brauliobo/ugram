<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import styles from './featureDetailsPopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const rows = computed(() => props.popupProps.rows || []);
const buttons = computed(() => props.popupProps.buttons || []);
const title = computed(() => props.popupProps.title || '');
const subtitle = computed(() => props.popupProps.subtitle || '');
const caption = computed(() => props.popupProps.caption || {});

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

async function clickButton(button) {
  const result = await button.onClick?.(() => props.controller.requestClose());
  if(result !== false) props.controller.requestClose();
}

onBeforeUnmount(() => i18n.dispose?.());

const closeIcon = getIconContent('close');
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="feature-details-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
  div(:class="styles.hero")
    div(:class="styles.sticker" aria-hidden="true") {{ props.popupProps.sticker?.emoji || '★' }}
    h2(v-if="title" :class="styles.title") {{ title }}
    p(v-if="subtitle" :class="styles.subtitle") {{ subtitle }}
  ul(:class="styles.list")
    li(v-for="row in rows" :key="row.title" :class="styles.row")
      span.tgico(:class="styles.rowIcon" aria-hidden="true") {{ getIconContent(row.icon) }}
      div
        strong {{ row.title }}
        small(v-if="row.subtitle") {{ row.subtitle }}
  div(v-if="caption.title || caption.subtitle" :class="styles.caption")
    strong(v-if="caption.title") {{ caption.title }}
    p(v-if="caption.subtitle") {{ caption.subtitle }}
  footer(:class="styles.footer")
    button(v-for="button in buttons" :key="button.text" type="button" :class="button.isSecondary ? styles.secondary : 'btn-primary'" @click="clickButton(button)") {{ button.text }}
</template>

