<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {slowModeTimer} from '@components/chat/utils';
import {getIconContent} from '@components/icon';
import {wrapStoriesStealthModeDuration} from '@components/wrappers/wrapDuration';
import tsNow from '@helpers/tsNow';
import {i18n} from '@lib/langPack';
import iconStyles from '@components/featureDetailsIconSticker.module.scss';
import styles from '@components/popups/featureDetailsPopup.module.scss';

const props = defineProps({
  isPremium: {type: Boolean, required: true},
  pastPeriod: {type: Number, required: true},
  futurePeriod: {type: Number, required: true},
  cooldownUntilDate: {type: Number, default: 0},
  onUnlock: {type: Function, required: true},
  onActivate: {type: Function, required: true},
  onClose: {type: Function, required: true}
});

const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const row1SubtitleRef = ref(null);
const row2SubtitleRef = ref(null);
const cooldownButtonRef = ref(null);
const busy = ref(false);

let disposeCooldownTimer;

const closeIcon = getIconContent('close');
const eyeIcon = getIconContent('eye2');
const backwardIcon = getIconContent('backward_5');
const forwardIcon = getIconContent('forward_25');

const getLeftCooldown = () => (props.cooldownUntilDate || 0) - tsNow(true);
const isOnCooldown = computed(() => props.isPremium && getLeftCooldown() > 0);

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const title = computed(() => t('Stories.StealthMode.Title'));
const subtitle = computed(() => t('Stories.StealthMode.Subtitle'));
const row1Title = computed(() => t('Stories.StealthMode.Row1.Title'));
const row2Title = computed(() => t('Stories.StealthMode.Row2.Title'));
const unlockLabel = computed(() => t('Stories.StealthMode.Unlock'));
const activateLabel = computed(() => t('Stories.StealthMode.Button'));

function renderSubtitles() {
  if(row1SubtitleRef.value) {
    row1SubtitleRef.value.replaceChildren(
      i18n('Stories.StealthMode.Row1.Subtitle', [
        wrapStoriesStealthModeDuration(props.pastPeriod)
      ])
    );
  }
  if(row2SubtitleRef.value) {
    row2SubtitleRef.value.replaceChildren(
      i18n('Stories.StealthMode.Row2.Subtitle', [
        wrapStoriesStealthModeDuration(props.futurePeriod)
      ])
    );
  }
}

function renderCooldownButton() {
  if(!cooldownButtonRef.value || !isOnCooldown.value) return;
  disposeCooldownTimer?.();
  const {element, dispose} = slowModeTimer(getLeftCooldown);
  disposeCooldownTimer = dispose;
  cooldownButtonRef.value.replaceChildren(i18n('Stories.StealthMode.Cooldown', [element]));
}

async function handleAction() {
  if(busy.value) return;
  if(!props.isPremium) {
    props.onUnlock();
    props.onClose();
    return;
  }
  if(isOnCooldown.value) {
    props.onClose();
    return;
  }
  busy.value = true;
  try {
    await props.onActivate();
    props.onClose();
  } finally {
    busy.value = false;
  }
}

i18nAdapter.subscribe(() => {
  languageVersion.value++;
  renderSubtitles();
  renderCooldownButton();
}, lifecycle);

onMounted(() => {
  renderSubtitles();
  renderCooldownButton();
});

onBeforeUnmount(() => {
  disposeCooldownTimer?.();
  lifecycle.dispose();
});
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="stories-stealth-mode-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.onClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
  div(:class="styles.hero")
    div(:class="[styles.sticker, iconStyles.Container, 'background-gradient-stories']" aria-hidden="true")
      span.tgico(:class="iconStyles.Icon") {{ eyeIcon }}
    h2(:class="styles.title") {{ title }}
    p(:class="styles.subtitle") {{ subtitle }}
  ul(:class="styles.list")
    li(:class="styles.row")
      span.tgico(:class="styles.rowIcon" aria-hidden="true") {{ backwardIcon }}
      div
        strong {{ row1Title }}
        small(ref="row1SubtitleRef")
    li(:class="styles.row")
      span.tgico(:class="styles.rowIcon" aria-hidden="true") {{ forwardIcon }}
      div
        strong {{ row2Title }}
        small(ref="row2SubtitleRef")
  footer(:class="styles.footer")
    button.btn-primary.btn-color-primary(
      v-if="isOnCooldown"
      ref="cooldownButtonRef"
      type="button"
      data-testid="stories-stealth-mode-cooldown"
      @click="handleAction"
    )
    button.btn-primary.btn-color-primary(
      v-if="!isOnCooldown"
      type="button"
      :disabled="busy"
      data-testid="stories-stealth-mode-action"
      @click="handleAction"
    ) {{ props.isPremium ? activateLabel : unlockLabel }}
</template>
