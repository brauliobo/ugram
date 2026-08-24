<script setup lang="ts">
import {onMounted, onUnmounted, ref} from 'vue';

import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import {IS_MOBILE_SAFARI} from '@environment/userAgent';
import loadFonts from '@helpers/dom/loadFonts';
import {doubleRaf} from '@helpers/schedulers';
import pause from '@helpers/schedulers/pause';
import themeController from '@helpers/themeController';
import {getIconContent} from '@components/icon';
import {changeAccount} from '@lib/accounts/changeAccount';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import {getValidatedAccount} from '@lib/accounts/getValidatedAccount';
import sessionStorage from '@lib/sessionStorage';

import {bootstrapIm} from '@/pages/bootstrapIm';
import {navigateAuth, subscribeAuthNavigation} from '@/pages/authFlow';
import styles from '@/pages/authFlow.module.scss';
import type {CardSpec} from '@/pages/authFlow';
import AuthCodeCard from '@/vue/auth/AuthCodeCard.vue';
import EmailRecoverCard from '@/vue/auth/EmailRecoverCard.vue';
import PasswordCard from '@/vue/auth/PasswordCard.vue';
import SignImportCard from '@/vue/auth/SignImportCard.vue';
import SignInCard from '@/vue/auth/SignInCard.vue';
import SignQRCard from '@/vue/auth/SignQRCard.vue';
import SignUpCard from '@/vue/auth/SignUpCard.vue';

const props = defineProps<{
  initialCard: CardSpec
}>();

const card = ref<CardSpec>(props.initialCard);
const hostEl = ref<HTMLDivElement | null>(null);
const hostOpacity = ref<string | number>(0);
const showBackButton = getCurrentAccount() !== 1;
const backIcon = getIconContent('back');
const themeIcon = getIconContent('darkmode_filled');

let unsubscribeNavigation: (() => void) | undefined;

function navigate(spec: CardSpec) {
  navigateAuth(spec);
}

async function back() {
  await sessionStorage.set({should_animate_main: 1});
  const previousAccount = getValidatedAccount(await sessionStorage.get('previous_account'));
  await sessionStorage.delete('previous_account');

  const host = hostEl.value;
  if(host) {
    host.classList.add(styles.hostExit);
    await doubleRaf();
    host.classList.add(styles.hostExiting);
    await pause(200);
  }

  changeAccount(previousAccount);
}

async function toIm() {
  hostEl.value?.classList.add(styles.leaving);
  await bootstrapIm();
}

function toggleTheme(event: MouseEvent) {
  const target = event.currentTarget as HTMLElement;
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
    host.classList.add(styles.hostEnter);
  }

  await fontsPromise;
  if(!hostEl.value) return;
  host.style.opacity = '';
  hostOpacity.value = '';

  if(!shouldAnimate) return;

  await pause(20);
  await doubleRaf();
  if(!hostEl.value) return;
  host.classList.add(styles.hostEntering);
  await pause(1000);
  if(!hostEl.value) return;
  host.classList.remove(styles.hostEnter, styles.hostEntering);
}

onMounted(() => {
  unsubscribeNavigation = subscribeAuthNavigation((spec) => {
    card.value = spec;
  });
  void runEnterSequence();
});

onUnmounted(() => unsubscribeNavigation?.());
</script>

<template lang="pug">
div#auth-pages.whole(:class="styles.host" ref="hostEl" :style="{opacity: hostOpacity}")
  button.btn-icon.back(:class="styles.closeButton" type="button" data-testid="auth-back-button" @click="back" v-if="showBackButton")
    span.tgico {{ backIcon }}
  button.btn-icon.darkmode_filled(:class="styles.themeButton" type="button" data-testid="auth-theme-button" @click="toggleTheme")
    span.tgico {{ themeIcon }}
  div.scrollable.scrollable-y(:class="[styles.scrollable, (!IS_TOUCH_SUPPORTED || IS_MOBILE_SAFARI) && 'no-scrollbar']")
    div(:class="[styles.placeholder, styles.placeholderTop]")
    div(:class="styles.cardsContainer")
      SignInCard(v-if="card.name === 'signIn'" @navigate="navigate" @to-im="toIm")
      AuthCodeCard(v-else-if="card.name === 'authCode'" :spec="card" @navigate="navigate" @to-im="toIm")
      PasswordCard(v-else-if="card.name === 'password'" :spec="card" @navigate="navigate" @to-im="toIm")
      SignUpCard(v-else-if="card.name === 'signUp'" :spec="card" @navigate="navigate" @to-im="toIm")
      EmailRecoverCard(v-else-if="card.name === 'emailRecover'" :spec="card" @navigate="navigate" @to-im="toIm")
      SignQRCard(v-else-if="card.name === 'signQR'" :spec="card" @navigate="navigate" @to-im="toIm")
      SignImportCard(v-else :spec="card" @navigate="navigate" @to-im="toIm")
    div(:class="styles.placeholder")
</template>
