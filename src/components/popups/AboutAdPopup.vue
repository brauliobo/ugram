<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {i18n} from '@lib/langPack';
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';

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
DsPopupLayout.about-ad-popup(gap="md" data-testid="about-ad-popup-content")
  template(#header="")
    DsStack(direction="row" align="center" justify="start")
      button.btn-icon.about-ad-close(type="button" :aria-label="t('Close')" @click="props.onClose()")
        DsIcon(name="close" size="lg")
  DsStack.about-ad-hero(align="center" gap="sm")
    .about-ad-emblem(aria-hidden="true")
      DsIcon.about-ad-emblem-icon(name="ads")
    h2.about-ad-title {{ title }}
    p.about-ad-subtitle {{ subtitle }}
  ul.about-ad-list
    li(v-for="row in rows" :key="row.title")
      DsRow.about-ad-row(:title="t(row.title)" :subtitle="t(row.subtitle)")
        template(#leading="")
          DsIcon(:name="row.icon" size="2xl" accent)
  DsSection(variant="subtle" gap="xs")
    strong {{ captionTitle }}
    p.about-ad-caption-text(ref="captionSubtitleRef")
  template(#footer="")
    DsButton(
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
