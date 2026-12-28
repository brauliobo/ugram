<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import ripple from '@components/ripple';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import I18n, {i18n} from '@lib/langPack';
import lottieLoader from '@lib/lottie/lottieLoader';
import iconStyles from '@components/featureDetailsIconSticker.module.scss';
import mediaHeaderStyles from '@components/mediaHeader.module.scss';
import styles from '@components/popups/collectibleInfo.module.scss';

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
const openBtnRef = ref(null);
const copyBtnRef = ref(null);

const openLabel = computed(() => I18n.format('FragmentUsernameOpen', true));
const copyLabel = computed(() => I18n.format(props.phone ? 'Text.CopyLabel_PhoneNumber' : 'CopyLink', true));

let animationPromise;
let openRipple;
let copyRipple;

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

  if(openBtnRef.value) {
    openRipple = ripple(openBtnRef.value);
  }
  if(copyBtnRef.value) {
    copyRipple = ripple(copyBtnRef.value);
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
  openRipple?.dispose?.();
  copyRipple?.dispose?.();
  animationPromise?.then((animation) => animation?.remove());
});
</script>

<template lang="pug">
.popup-body(:class="styles.body")
  div(:class="[mediaHeaderStyles.container, styles.header]")
    div(:class="mediaHeaderStyles.sticker" :style="{'--sticker-size': '72px'}")
      div(:class="[iconStyles.Container, styles.icon]")
        div(ref="lottieRef" :style="{'--size': '64px'}" @click="restartLottie")
    div(ref="titleRef" :class="[mediaHeaderStyles.title, 'text-center', 'text-overflow-wrap']")
      button(ref="entityBtnRef" type="button" :class="styles.entity" @click="copyEntity") {{ formatted }}
    div(ref="ownerSlotRef" :style="{display: 'contents'}")
    div(ref="subtitleRef" :class="[mediaHeaderStyles.subtitle, 'text-center']")
.popup-footer.popup-footer-abitlarger
  button.popup-footer-button.btn-primary.btn-color-primary(
    ref="openBtnRef"
    type="button"
    @click="openFragment"
  ) {{ openLabel }}
  button.popup-footer-button.btn-primary.btn-transparent.primary.text-bold(
    ref="copyBtnRef"
    type="button"
    @click="copyLink"
  ) {{ copyLabel }}
</template>
