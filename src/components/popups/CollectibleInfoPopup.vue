<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import I18n, {i18n} from '@lib/langPack';
import lottieLoader from '@lib/lottie/lottieLoader';
import DsButton from '@/vue/common/DsButton.vue';
import DsStack from '@/vue/common/DsStack.vue';

const props = defineProps({
  phone: {type: String, default: undefined},
  formatted: {type: String, required: true},
  ownerElement: {type: Object, required: true},
  purchaseDate: {type: String, required: true},
  cryptoAmount: {type: String, required: true},
  fiat: {type: String, default: undefined},
  url: {type: String, required: true},
  onCopy: {type: Function, required: true},
  onReady: {type: Function, default: null}
});

const lottieRef = ref(null);
const titleRef = ref(null);
const entityBtnRef = ref(null);
const ownerSlotRef = ref(null);
const subtitleRef = ref(null);

const openLabel = computed(() => I18n.format('FragmentUsernameOpen', true));
const copyLabel = computed(() => I18n.format(props.phone ? 'Text.CopyLabel_PhoneNumber' : 'CopyLink', true));

let animationPromise;

function restartLottie() {
  animationPromise?.then((animation) => animation?.playOrRestart());
}

function copyEntity() {
  props.onCopy(false);
}

function openFragment() {
  safeWindowOpen(props.url);
}

function copyLink() {
  props.onCopy(true);
}

onMounted(() => {
  if(titleRef.value && entityBtnRef.value) {
    const titleNode = i18n(
      props.phone ? 'FragmentPhoneTitle' : 'FragmentUsernameTitle',
      [entityBtnRef.value]
    );
    titleRef.value.replaceChildren(titleNode);
  }

  if(ownerSlotRef.value && props.ownerElement) {
    ownerSlotRef.value.replaceChildren(props.ownerElement);
  }

  if(subtitleRef.value) {
    const dateSpan = document.createElement('span');
    dateSpan.textContent = props.purchaseDate;
    let fiatArg = '';
    if(props.fiat) {
      fiatArg = document.createElement('span');
      fiatArg.textContent = `(${props.fiat})`;
    }
    const subtitleNode = i18n(
      props.phone ? 'FragmentPhoneMessage' : 'FragmentUsernameMessage',
      [dateSpan, props.cryptoAmount, fiatArg]
    );
    subtitleRef.value.replaceChildren(subtitleNode);
  }

  if(lottieRef.value) {
    animationPromise = lottieLoader.loadAnimationAsAsset({
      container: lottieRef.value,
      loop: false,
      autoplay: true,
      width: 64,
      height: 64,
      group: 'none',
      color: [255, 255, 255]
    }, props.phone ? 'collectible_phone' : 'collectible_username');
    animationPromise?.then(
      () => props.onReady?.(),
      () => props.onReady?.()
    );
  } else {
    props.onReady?.();
  }
});

onBeforeUnmount(() => {
  animationPromise?.then((animation) => animation?.remove());
});
</script>

<template lang="pug">
.popup-body.collectible-body
  DsStack.collectible-header(align="center" gap="lg")
    .collectible-sticker
      .collectible-emblem
        .collectible-lottie(ref="lottieRef" @click="restartLottie")
    .collectible-title.text-center.text-overflow-wrap(ref="titleRef")
      button.collectible-entity(ref="entityBtnRef" type="button" @click="copyEntity") {{ formatted }}
    .collectible-owner-slot(ref="ownerSlotRef")
    .collectible-subtitle.text-center(ref="subtitleRef")
.popup-footer.popup-footer-abitlarger
  DsStack(gap="xs" full-width)
    DsButton.popup-footer-button(variant="primary" size="lg" full-width @click="openFragment") {{ openLabel }}
    DsButton.popup-footer-button.text-bold(variant="ghost" size="lg" full-width @click="copyLink") {{ copyLabel }}
</template>

<style scoped>
.collectible-body {
  padding: var(--ds-space-8) var(--ds-space-4) var(--ds-space-2);
}

.collectible-sticker {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-size-72);
  height: var(--ds-size-72);
  margin: var(--ds-space-0-5) auto var(--ds-space-2);
}

.collectible-emblem {
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-size-72);
  height: var(--ds-size-72);
  border-radius: var(--ds-radius-round);
  background-color: var(--primary-color);
  color: var(--ds-color-white);
}

.collectible-lottie {
  width: var(--ds-space-16);
  height: var(--ds-space-16);
  cursor: pointer;
}

.collectible-title {
  padding-inline: var(--ds-space-4);
  font-size: var(--type-display-size);
  line-height: var(--type-display-leading);
  font-weight: var(--font-weight-bold);
}

.collectible-entity {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: var(--link-color);
  cursor: pointer;
}

.collectible-owner-slot {
  display: contents;
}

.collectible-subtitle {
  padding-inline: var(--ds-space-4);
  font-size: var(--type-body-size);
  line-height: var(--type-body-leading);
}
</style>
