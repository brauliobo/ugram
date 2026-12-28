<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import {i18n} from '@lib/langPack';
import iconStyles from '@components/featureDetailsIconSticker.module.scss';
import styles from '@components/popups/featureDetailsPopup.module.scss';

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

const closeIcon = getIconContent('close');
const adsIcon = getIconContent('ads');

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
div(:class="styles.popup" data-testid="about-ad-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.onClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
  div(:class="styles.hero")
    div(:class="[styles.sticker, iconStyles.Container]" aria-hidden="true")
      span.tgico(:class="iconStyles.Icon") {{ adsIcon }}
    h2(:class="styles.title") {{ title }}
    p(:class="styles.subtitle") {{ subtitle }}
  ul(:class="styles.list")
    li(v-for="row in rows" :key="row.title" :class="styles.row")
      span.tgico(:class="styles.rowIcon" aria-hidden="true") {{ getIconContent(row.icon) }}
      div
        strong {{ t(row.title) }}
        small {{ t(row.subtitle) }}
  div(:class="styles.caption")
    strong {{ captionTitle }}
    p(ref="captionSubtitleRef")
  footer(:class="styles.footer")
    button.btn-primary.btn-color-primary(
      type="button"
      data-testid="about-ad-confirm"
      @click="props.onClose()"
    ) {{ actionLabel }}
</template>
