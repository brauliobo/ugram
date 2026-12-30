<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {i18n} from '@lib/langPack';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Row from '@/vue/common/layout/Row.vue';
import Section from '@/vue/common/layout/Section.vue';
import Stack from '@/vue/common/layout/Stack.vue';

const props = defineProps({
  onClose: {type: Function, required: true}
});

const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const captionSubtitleRef = ref(null);

const rows = [
  {icon: 'lock', title: 'RevenueSharingAdsInfo1Title', subtitle: 'RevenueSharingAdsInfo1Subtitle'},
  {icon: 'revenue', title: 'RevenueSharingAdsInfo2Title', subtitle: 'RevenueSharingAdsInfo2Subtitle'},
  {icon: 'nochannel', title: 'RevenueSharingAdsInfo3Title', subtitle: 'RevenueSharingAdsInfo3Subtitle'}
];

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const title = computed(() => t('AboutRevenueSharingAds'));
const subtitle = computed(() => t('RevenueSharingAdsAlertSubtitle'));
const captionTitle = computed(() => t('RevenueSharingAdsInfo4Title'));
const actionLabel = computed(() => t('RevenueSharingAdsAlertButton'));

function renderCaptionSubtitle() {
  if(!captionSubtitleRef.value) return;
  captionSubtitleRef.value.replaceChildren(
    i18n('RevenueSharingAdsInfo4Subtitle2', [i18n('RevenueSharingAdsInfo4SubtitleLearnMore1')])
  );
}

i18nAdapter.subscribe(() => {
  languageVersion.value++;
  renderCaptionSubtitle();
}, lifecycle);

onMounted(() => {
  renderCaptionSubtitle();
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
PopupLayout.about-ad-popup(gap="md" data-testid="about-ad-popup-content")
  template(#header="")
    Stack(direction="row" align="center" justify="start")
      button.btn-icon.about-ad-close(type="button" :aria-label="t('Close')" @click="props.onClose()")
        Icon(name="close" size="lg")
  Stack.about-ad-hero(align="center" gap="sm")
    .about-ad-emblem(aria-hidden="true")
      Icon.about-ad-emblem-icon(name="ads")
    h2.about-ad-title {{ title }}
    p.about-ad-subtitle {{ subtitle }}
  ul.about-ad-list
    li(v-for="row in rows" :key="row.title")
      Row.about-ad-row(:title="t(row.title)" :subtitle="t(row.subtitle)")
        template(#leading="")
          Icon(:name="row.icon" size="2xl" accent)
  Section(variant="subtle" gap="xs")
    strong {{ captionTitle }}
    p.about-ad-caption-text(ref="captionSubtitleRef")
  template(#footer="")
    Button(
      variant="primary"
      size="lg"
      full-width
      test-id="about-ad-confirm"
      @click="props.onClose()"
    ) {{ actionLabel }}
</template>

<style scoped>
.about-ad-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  max-height: calc(100vh - var(--ds-space-8));
  padding: var(--ds-space-4);
}

.about-ad-close {
  width: var(--ds-space-10);
  height: var(--ds-space-10);
}

.about-ad-hero {
  text-align: center;
}

.about-ad-emblem {
  display: grid;
  place-items: center;
  width: var(--ds-size-100);
  height: var(--ds-size-100);
  border-radius: var(--ds-radius-round);
  background-color: var(--primary-color);
  color: var(--ds-color-white);
}

.about-ad-emblem-icon {
  font-size: calc(var(--ds-size-100) * 0.6);
}

.about-ad-title {
  margin: var(--ds-space-2) 0 0;
  font-size: var(--ds-text-3xl);
}

.about-ad-subtitle {
  margin: 0;
  color: var(--secondary-text-color);
}

.about-ad-list {
  display: grid;
  gap: var(--ds-space-2);
  margin: var(--ds-space-2) 0 0;
  padding: 0;
  list-style: none;
}

.about-ad-row {
  padding-inline: 0;
}

.about-ad-caption-text {
  margin: 0;
  color: var(--secondary-text-color);
}
</style>
