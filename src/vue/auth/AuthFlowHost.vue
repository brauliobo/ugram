<script setup>
import {onMounted, onUnmounted, ref} from 'vue';
import Modes from '@config/modes';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import {IS_MOBILE_SAFARI} from '@environment/userAgent';
import loadFonts from '@helpers/dom/loadFonts';
import {doubleRaf} from '@helpers/schedulers';
import pause from '@helpers/schedulers/pause';
import themeController from '@helpers/themeController';
import {changeAccount, supportsNativeTelegramAccountSwitch} from '@lib/accounts/changeAccount';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import {getValidatedAccount} from '@lib/accounts/getValidatedAccount';
import sessionStorage from '@lib/sessionStorage';
import {bootstrapIm} from '@/pages/bootstrapIm';
import backend from '@backend';
import {AuthStepKind} from '@backend/contract/auth';
import LoginPaymentCard from '@/vue/auth/LoginPaymentCard.vue';
import AuthCodeCard from '@/vue/auth/AuthCodeCard.vue';
import EmailRecoverCard from '@/vue/auth/EmailRecoverCard.vue';
import PasswordCard from '@/vue/auth/PasswordCard.vue';
import SignImportCard from '@/vue/auth/SignImportCard.vue';
import SignInCard from '@/vue/auth/SignInCard.vue';
import SignQRCard from '@/vue/auth/SignQRCard.vue';
import SignUpCard from '@/vue/auth/SignUpCard.vue';
import Icon from '@/vue/common/display/Icon.vue';

const props = defineProps({initialAuthState: {type: null, required: false}});
const step = ref(null);
const hostEl = ref(null);
const hostOpacity = ref(0);
const showBackButton = getCurrentAccount() !== 1;
let unsubscribeAuth;
let leaving = false;

async function back() {
  await sessionStorage.set({should_animate_main: 1});
  const previousAccount = getValidatedAccount(await sessionStorage.get('previous_account'));
  await sessionStorage.delete('previous_account');
  const hasNativeAccountSwitch = supportsNativeTelegramAccountSwitch();
  if(!hasNativeAccountSwitch) {
    const host = hostEl.value;
    if(host) {
      host.classList.add('is-host-exit');
      await doubleRaf();
      host.classList.add('is-host-exiting');
      await pause(200);
    }
  }
  changeAccount(previousAccount);
}

async function toIm() {
  if(leaving) return;
  leaving = true;
  if(Modes.test && window.__authE2EOnToIm) {
    window.__authE2EOnToIm();
    return;
  }
  hostEl.value?.classList.add('is-leaving');
  await bootstrapIm();
}

function toggleTheme(event) {
  const target = event.currentTarget;
  const icon = target.querySelector('.tgico') ?? target;
  const rect = icon.getBoundingClientRect();
  themeController.switchTheme(undefined, {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2
  });
}

async function runEnterSequence() {
  const fontsPromise = loadFonts();
  const shouldAnimate = await sessionStorage.get('should_animate_auth');
  const host = hostEl.value;
  if(!host) return;
  if(shouldAnimate) {
    await sessionStorage.delete('should_animate_auth');
    host.classList.add('is-host-enter');
  }
  await fontsPromise;
  if(!hostEl.value) return;
  host.style.opacity = '';
  hostOpacity.value = '';
  if(!shouldAnimate) return;
  await pause(20);
  await doubleRaf();
  if(!hostEl.value) return;
  host.classList.add('is-host-entering');
  await pause(1000);
  if(!hostEl.value) return;
  host.classList.remove('is-host-enter', 'is-host-entering');
}

onMounted(() => {
  unsubscribeAuth = backend.auth.subscribe((nextStep) => {
    step.value = nextStep;
    if(nextStep?.kind === AuthStepKind.AUTHENTICATED) {
      void toIm();
    }
  });
  void backend.auth.start({params: {authState: props.initialAuthState}});
  void runEnterSequence();
});
onUnmounted(() => unsubscribeAuth?.());
</script>

<template lang="pug">
#auth-pages.whole.auth-flow-host(ref="hostEl" :style="{opacity: hostOpacity}")
  button.btn-icon.back.auth-flow__close-button(
    v-if="showBackButton"
    type="button"
    data-testid="auth-back-button"
    @click="back"
  )
    Icon(name="back")
  button.btn-icon.darkmode_filled.auth-flow__theme-button(
    type="button"
    data-testid="auth-theme-button"
    @click="toggleTheme"
  )
    Icon(name="darkmode_filled")
  .scrollable.scrollable-y.auth-flow__scrollable(:class="[(!IS_TOUCH_SUPPORTED || IS_MOBILE_SAFARI) && 'no-scrollbar']")
    .auth-flow__placeholder.auth-flow__placeholder--top
    .auth-flow__cards-container(v-if="step && step.kind !== AuthStepKind.AUTHENTICATED")
      SignInCard(v-if="step.kind === AuthStepKind.IDENTIFIER" :step="step")
      LoginPaymentCard(v-else-if="step.kind === AuthStepKind.PAYMENT" :step="step")
      AuthCodeCard(v-else-if="step.kind === AuthStepKind.CODE && !step.isPasswordRecovery" :step="step")
      EmailRecoverCard(v-else-if="step.kind === AuthStepKind.CODE && step.isPasswordRecovery" :step="step")
      PasswordCard(v-else-if="step.kind === AuthStepKind.PASSWORD" :step="step")
      SignUpCard(v-else-if="step.kind === AuthStepKind.SIGNUP" :step="step")
      SignQRCard(v-else-if="step.kind === AuthStepKind.QR" :step="step")
      SignImportCard(v-else-if="step.kind === AuthStepKind.TOKEN" :step="step")
    .auth-flow__placeholder
</template>

<style scoped lang="scss">
@use '../../scss/shared' as *;

$corner-button-inset: var(--ds-space-6);
$corner-button-size: var(--ds-space-10);

.auth-flow-host {
  max-width: 100%;
  overflow: hidden;

  :deep(.btn-primary) {
    text-transform: uppercase;

    .inline-icon {
      margin-inline-start: var(--ds-space-0-5);
    }
  }

  :deep(.input-wrapper) {
    margin-top: var(--ds-space-8);
    flex: 0 0 auto;
  }

  &.is-leaving {
    .auth-flow__close-button,
    .auth-flow__theme-button {
      opacity: 0;
      pointer-events: none;
    }
  }

  &.is-host-enter {
    transition: var(--ds-duration-xl);
    opacity: 0;
    transform: translateX(var(--ds-size-100));
  }

  &.is-host-entering {
    transform: translateX(0);
    opacity: 1;
  }

  &.is-host-exit {
    transition: var(--ds-duration-md);
    transform: scale(1);
    opacity: 1;
  }

  &.is-host-exiting {
    transform: scale(1.025);
    opacity: 0;
  }
}

.auth-flow__close-button,
.auth-flow__theme-button {
  position: fixed;
  display: flex;
  top: $corner-button-inset;
  z-index: 100;
  background-color: var(--message-highlighting-color);
  color: var(--ds-color-white);

  @include hover-global() {
    background-color: color-mix(in srgb, var(--message-highlighting-color) var(--ds-pct-65), transparent) !important;
  }
}

.auth-flow__close-button {
  left: $corner-button-inset;
}

.auth-flow__theme-button {
  right: $corner-button-inset;
}

.auth-flow__scrollable {
  display: flex;
  flex-direction: column;
  position: relative;
  margin: 0 auto;
  padding: 0 var(--ds-space-4);
  opacity: 1;
  transition: opacity var(--transition-standard-in);
}

.auth-flow__placeholder {
  flex: 1;
  min-height: var(--ds-space-4);
  width: 100%;
}

.auth-flow__placeholder--top {
  min-height: calc(#{$corner-button-inset} + #{$corner-button-size} + var(--ds-space-4));
}

.auth-flow__cards-container {
  margin: 0 auto;
  position: relative;
  width: min(var(--ds-size-384), 100%);
}
</style>
