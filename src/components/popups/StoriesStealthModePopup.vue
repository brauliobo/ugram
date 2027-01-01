<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import eachSecond from '@helpers/eachSecond';
import {toastNew} from '@components/toast';
import {wrapSlowModeLeftDuration, wrapStoriesStealthModeDuration} from '@components/wrappers/wrapDuration';
import tsNow from '@helpers/tsNow';
import {i18n} from '@lib/langPack';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Row from '@/vue/common/layout/Row.vue';
import Stack from '@/vue/common/layout/Stack.vue';

const props = defineProps({
  isPremium: {type: Boolean, required: true},
  pastPeriod: {type: Number, required: true},
  futurePeriod: {type: Number, required: true},
  activeUntilDate: {type: Number, default: 0},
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

const now = ref(tsNow(true));
const active = computed(() => props.activeUntilDate > now.value);
const isOnCooldown = computed(() => props.isPremium && (active.value || props.cooldownUntilDate > now.value));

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
  const until = active.value ? props.activeUntilDate : props.cooldownUntilDate;
  const label = active.value ? 'Stories.StealthMode.Placeholder' : 'Stories.StealthMode.Cooldown';
  cooldownButtonRef.value.replaceChildren(i18n(label, [wrapSlowModeLeftDuration(until - now.value)]));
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
  } catch{
    toastNew({langPackKey: 'Error.AnError'});
  } finally {
    busy.value = false;
  }
}

i18nAdapter.subscribe(() => {
  languageVersion.value++;
  renderSubtitles();
  renderCooldownButton();
}, lifecycle);

let disposeCountdown;
onMounted(() => {
  renderSubtitles();
  if(isOnCooldown.value) disposeCountdown = eachSecond(() => {
    now.value = tsNow(true);
    renderCooldownButton();
  });
});

onBeforeUnmount(() => {
  disposeCountdown?.();
  lifecycle.dispose();
});
</script>

<template lang="pug">
PopupLayout.stealth-popup(gap="md" data-testid="stories-stealth-mode-popup-content")
  template(#header="")
    Stack(direction="row" align="center" justify="start")
      button.btn-icon.stealth-close(type="button" :aria-label="t('Close')" @click="props.onClose()")
        Icon(name="close" size="lg")
  Stack.stealth-hero(align="center" gap="sm")
    .stealth-emblem.background-gradient-stories(aria-hidden="true")
      Icon.stealth-emblem-icon(name="eye2")
    h2.stealth-title {{ title }}
    p.stealth-subtitle {{ subtitle }}
  ul.stealth-list
    li
      Row.stealth-row
        template(#leading="")
          Icon(name="backward_5" size="2xl" accent)
        strong.stealth-row-title {{ row1Title }}
        small.stealth-row-subtitle(ref="row1SubtitleRef")
    li
      Row.stealth-row
        template(#leading="")
          Icon(name="forward_25" size="2xl" accent)
        strong.stealth-row-title {{ row2Title }}
        small.stealth-row-subtitle(ref="row2SubtitleRef")
  template(#footer="")
    Button(
      v-if="isOnCooldown"
      variant="primary"
      size="lg"
      full-width
      test-id="stories-stealth-mode-cooldown"
      @click="handleAction"
    )
      span(ref="cooldownButtonRef")
    Button(
      v-if="!isOnCooldown"
      variant="primary"
      size="lg"
      full-width
      :disabled="busy"
      :loading="busy"
      test-id="stories-stealth-mode-action"
      @click="handleAction"
    ) {{ props.isPremium ? activateLabel : unlockLabel }}
</template>

<style scoped>
.stealth-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  max-height: calc(100vh - var(--ds-space-8));
  padding: var(--ds-space-4);
}

.stealth-close {
  width: var(--ds-space-10);
  height: var(--ds-space-10);
}

.stealth-hero {
  text-align: center;
}

.stealth-emblem {
  display: grid;
  place-items: center;
  width: var(--ds-size-100);
  height: var(--ds-size-100);
  border-radius: var(--ds-radius-round);
  background: linear-gradient(225deg, var(--ds-color-green-unread), var(--ds-color-blue-story));
  color: var(--ds-color-white);
}

.stealth-emblem-icon {
  font-size: calc(var(--ds-size-100) * 0.6);
}

.stealth-title {
  margin: var(--ds-space-2) 0 0;
  font-size: var(--ds-text-3xl);
}

.stealth-subtitle {
  margin: 0;
  color: var(--secondary-text-color);
}

.stealth-list {
  display: grid;
  gap: var(--ds-space-2);
  margin: var(--ds-space-2) 0 0;
  padding: 0;
  list-style: none;
}

.stealth-row {
  padding-inline: 0;
}

.stealth-row-title {
  display: block;
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-snug);
}

.stealth-row-subtitle {
  display: block;
  margin-top: var(--ds-space-0-5);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
}
</style>
