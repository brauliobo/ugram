<script setup lang="ts">
import {computed, onMounted, onUnmounted, ref} from 'vue';

import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import focusWhenConnected from '@helpers/dom/focusWhenConnected';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import commonStateStorage from '@lib/commonStateStorage';
import I18n from '@lib/langPack';
import lottieLoader from '@lib/lottie/lottieLoader';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createManagerAccess} from '@/vue/adapters/managers';
import CountryInputField from '@components/countryInputField';
import TelInputField from '@components/telInputField';
import type {HelpCountry, HelpCountryCode} from '@layer';

import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';
import type {CardSpec} from '@/pages/authFlow';
import AuthLanguageButton from '@/vue/auth/AuthLanguageButton.vue';
import AuthPasskeyButton from '@/vue/auth/AuthPasskeyButton.vue';

const emit = defineEmits<{
  navigate: [spec: CardSpec],
  'to-im': []
}>();

const managerAccess = createManagerAccess();
const accountManager = managerAccess.get('appAccountManager');
const appStateManager = managerAccess.get('appStateManager');
const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const languageVersion = ref(0);

i18nAdapter.subscribe(() => {
  ++languageVersion.value;
}, i18nLifecycle);

const countryMount = ref<HTMLDivElement | null>(null);
const telMount = ref<HTMLDivElement | null>(null);
const submitting = ref(false);
const hasValidInput = ref(false);

let countryInputField: CountryInputField;
let telInputField: TelInputField;
let telKeypressHandler: (event: KeyboardEvent) => void;
let cancelFocus: (() => void) | undefined;
let disposed = false;
let lastCountrySelected: HelpCountry | undefined;
let lastCountryCodeSelected: HelpCountryCode | undefined;
let overriding = false;

function t(key: any) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const nextText = computed(() => submitting.value ? t('PleaseWait') : t('Login.Next'));

function onCountryChange(country: HelpCountry, code: HelpCountryCode) {
  lastCountrySelected = country;
  lastCountryCodeSelected = code;

  if(!code || overriding || !telInputField) return;

  telInputField.value = '+' + code.country_code;
  telInputField.lastValue = telInputField.value;
  setTimeout(() => {
    if(disposed) return;
    telInputField.input.focus();
    placeCaretAtEnd(telInputField.input, true);
  }, 0);
}

function onTelInput(formatted: ReturnType<typeof import('@helpers/formatPhoneNumber').formatPhoneNumber>) {
  lottieLoader.loadLottieWorkers();

  const {country, code} = formatted || {};
  const countryName = country ? country.name || country.default_name : '';
  if(countryName !== countryInputField?.value && (
    !lastCountrySelected ||
      !country ||
      !code || (
      lastCountrySelected !== country &&
        lastCountryCodeSelected.country_code !== code.country_code
    )
  )) {
    overriding = true;
    countryInputField?.override(country, code, countryName);
    overriding = false;
  }

  hasValidInput.value = !!(country || (telInputField.value.length - 1) > 1);
}

async function submit() {
  if(disposed || !telInputField || !hasValidInput.value || submitting.value) return;

  submitting.value = true;
  const phoneNumber = telInputField.value;

  try {
    const code = await accountManager.sendSignInCode(phoneNumber);
    if(disposed) return;

    if(code._ === 'auth.sentCodeSuccess' && code.authorization._ === 'auth.authorization') {
      emit('to-im');
      return;
    }

    emit('navigate', {
      name: 'authCode',
      payload: Object.assign(code as any, {phone_number: phoneNumber})
    });
  } catch(err) {
    if(disposed) return;

    const error = err as ApiError;
    if(String(error.type) === 'PHONE_NUMBER_INVALID') {
      telInputField.input.classList.add('error');
      telInputField.label.textContent = t('Login.PhoneLabelInvalid');
      telInputField.label.style.visibility = 'visible';
      return;
    }

    console.error('auth.sendCode error:', err);
    telInputField.input.classList.remove('error');
    telInputField.label.style.visibility = '';
    telInputField.label.textContent = '';
    nextText.value;
  } finally {
    if(!disposed) submitting.value = false;
  }
}

async function prepareSignIn() {
  try {
    const nearestDcResult = await accountManager.prepareSignIn();
    if(disposed) return;

    if(!countryInputField.value.length && !telInputField.value.length) {
      countryInputField.selectCountryByIso2(nearestDcResult.country);
    }

    const langPack = commonStateStorage.getFromCache('langPack');
    if(langPack && !langPack.countries?.hash) {
      await I18n.getLangPackAndApply(langPack.lang_code);
      if(!disposed) telInputField.simulateInputEvent();
    }
  } catch(err) {
    if(!disposed) console.warn('[Auth] sign-in preparation unavailable', err);
  }
}

onMounted(() => {
  void appStateManager.pushToState('authState', {_: 'authStateSignIn'});

  countryInputField = new CountryInputField({onCountryChange});
  telInputField = new TelInputField({onInput: onTelInput});
  countryInputField.input.dataset.testid = 'auth-country-input';
  telInputField.input.dataset.testid = 'auth-phone-input';
  countryMount.value?.append(countryInputField.container);
  telMount.value?.append(telInputField.container);

  telKeypressHandler = (event) => {
    if(hasValidInput.value && !submitting.value && event.key === 'Enter') {
      event.preventDefault();
      void submit();
    }
  };
  telInputField.input.addEventListener('keypress', telKeypressHandler);

  if(!IS_TOUCH_SUPPORTED) {
    cancelFocus = focusWhenConnected(telInputField.input, () => !disposed);
  }

  void prepareSignIn();
});

onUnmounted(() => {
  disposed = true;
  i18nLifecycle.dispose();
  cancelFocus?.();

  if(telInputField && telKeypressHandler) {
    telInputField.input.removeEventListener('keypress', telKeypressHandler);
    telInputField.container.remove();
  }
  countryInputField?.destroy();
});
</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pageSignIn]" data-testid="auth-sign-in")
  div(:class="mediaStyles.container")
    div(:class="[mediaStyles.sticker, authStyles.logoContainer]" style="--sticker-size: 120px")
      svg(:class="authStyles.logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160")
        use(href="#logo")
    div(:class="[mediaStyles.title, 'text-center', 'text-overflow-wrap']") {{ t('Login.Title') }}
    div(:class="[mediaStyles.subtitle, mediaStyles.secondary, 'text-center']") {{ t('Login.StartText') }}
  form.input-wrapper(@submit.prevent="submit")
    div(ref="countryMount")
    div(ref="telMount")
    button.btn-primary.btn-color-primary(type="submit" data-testid="auth-submit" :disabled="!hasValidInput || submitting")
      span {{ nextText }}
      svg.preloader-circular(v-if="submitting" xmlns="http://www.w3.org/2000/svg" viewBox="25 25 50 50")
        circle.preloader-path(cx="50" cy="50" r="20" fill="none" stroke-miterlimit="10")
    AuthLanguageButton
  button.btn-primary.btn-secondary.btn-primary-transparent.primary(type="button" data-testid="auth-qr-button" :disabled="submitting" @click="emit('navigate', {name: 'signQR'})") {{ t('Login.QR.Login') }}
  AuthPasskeyButton(:disabled="submitting" @navigate="emit('navigate', $event)" @to-im="emit('to-im')")
</template>
