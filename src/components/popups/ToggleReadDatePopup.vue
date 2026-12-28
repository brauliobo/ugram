<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {i18n} from '@lib/langPack';

const props = defineProps({
  details: {type: Object, required: true},
  titles: {type: Array, required: true},
  isPremiumPurchaseBlocked: {type: Boolean, required: true},
  stickerContainer: {type: Object, required: true},
  onPrimaryAction: {type: Function, required: true},
  onPremiumAction: {type: Function, required: true}
});

const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const busy = ref(false);
const stickerHostRef = ref(null);
const subtitle1Ref = ref(null);
const subtitle2Ref = ref(null);

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const title1 = computed(() => t(props.details.title1));
const buttonText1 = computed(() => t(props.details.buttonText1));
const delimiterText = computed(() => t('PremiumOr'));
const title2 = computed(() => t(props.details.title2));
const buttonText2 = computed(() => t(props.details.buttonText2));

function renderSubtitles() {
  if(subtitle1Ref.value) {
    const key = props.isPremiumPurchaseBlocked ? props.details.lockedText : props.details.text1;
    subtitle1Ref.value.replaceChildren(i18n(key, [props.titles[0]]));
  }
  if(subtitle2Ref.value && !props.isPremiumPurchaseBlocked) {
    subtitle2Ref.value.replaceChildren(i18n(props.details.text2, [props.titles[1]]));
  }
}

async function handlePrimaryClick() {
  if(busy.value) return;
  busy.value = true;
  try {
    await props.onPrimaryAction();
  } finally {
    busy.value = false;
  }
}

i18nAdapter.subscribe(() => {
  languageVersion.value++;
  renderSubtitles();
}, lifecycle);

onMounted(() => {
  if(stickerHostRef.value && props.stickerContainer) {
    stickerHostRef.value.replaceChildren(props.stickerContainer);
  }
  renderSubtitles();
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
.popup-toggle-read-date-content(data-testid="toggle-read-date-popup-content")
  .popup-toggle-read-date-sticker(ref="stickerHostRef")
  .popup-toggle-read-date-title {{ title1 }}
  .popup-toggle-read-date-subtitle(ref="subtitle1Ref")
  button.btn-primary.btn-color-primary.popup-toggle-read-date-button(
    type="button"
    :disabled="busy"
    data-testid="toggle-read-date-primary"
    @click="handlePrimaryClick"
  ) {{ buttonText1 }}
  template(v-if="!props.isPremiumPurchaseBlocked")
    span.delimiter-with-text
      span.delimiter-with-text-stripe
      span {{ delimiterText }}
      span.delimiter-with-text-stripe
    .popup-toggle-read-date-title {{ title2 }}
    .popup-toggle-read-date-subtitle(ref="subtitle2Ref")
    button.btn-primary.btn-color-primary.popup-toggle-read-date-button.popup-gift-premium-confirm.shimmer(
      type="button"
      data-testid="toggle-read-date-premium"
      @click="props.onPremiumAction()"
    ) {{ buttonText2 }}
</template>
