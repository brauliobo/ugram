<script setup>
import {computed, onMounted, onUnmounted, ref, watch} from 'vue';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import focusWhenConnected from '@helpers/dom/focusWhenConnected';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import commonStateStorage from '@lib/commonStateStorage';
import I18n from '@lib/langPack';
import lottieLoader from '@lib/lottie/lottieLoader';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';

import CountryInputField from '@components/countryInputField';
import TelInputField from '@components/telInputField';
import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';
import AuthLanguageButton from '@/vue/auth/AuthLanguageButton.vue';
import AuthPasskeyButton from '@/vue/auth/AuthPasskeyButton.vue';
import backend from '@backend';
import {AuthErrorKind, AuthMethod, AuthStepKind} from '@backend/contract/auth';

const props = defineProps({step: {type: Object, required: true}});

const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
i18nAdapter.subscribe(() => {
  ++languageVersion.value;
}, i18nLifecycle);
const countryMount = ref(null);
const telMount = ref(null);
const submitting = ref(false);
const isPhone = computed(() => props.step.inputKind === 'phone');
const identifier = ref('');
const identifierInput = ref();
const invalid = ref(false);
const validPhone = ref(false);
const hasValidInput = computed(() => isPhone.value ? validPhone.value : !!identifier.value.trim());
let countryInputField;
let telInputField;
let telKeypressHandler;
let cancelFocus;
let disposed = false;
let lastCountrySelected;
let lastCountryDialCode;
let overriding = false;

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const nextText = computed(() => submitting.value ? t('PleaseWait') : t('Login.Next'));
const supportsQr = computed(() => props.step?.availableMethods?.includes(AuthMethod.QR));
const supportsPasskey = computed(() => props.step?.availableMethods?.includes(AuthMethod.PASSKEY));

function onCountryChange(country, code) {
  lastCountrySelected = country;
  const dialCode = backend.model.auth.countryDialCode(code);
  lastCountryDialCode = dialCode;
  if(!dialCode || overriding || !telInputField) return;
  telInputField.value = '+' + dialCode;
  telInputField.lastValue = telInputField.value;
  setTimeout(() => {
    if(disposed) return;
    telInputField.input.focus();
    placeCaretAtEnd(telInputField.input, true);
  }, 0);
}

function onTelInput(formatted) {
  lottieLoader.loadLottieWorkers();
  const {country, code} = formatted || {};
  const countryName = backend.model.auth.countryLabel(country);
  const dialCode = backend.model.auth.countryDialCode(code);
  if(countryName !== countryInputField?.value && (!lastCountrySelected ||
      !country ||
      !dialCode || (lastCountrySelected !== country &&
      lastCountryDialCode !== dialCode))) {
    overriding = true;
    countryInputField?.override(country, code, countryName);
    overriding = false;
  }
  validPhone.value = !!(country || (telInputField.value.length - 1) > 1);
}

async function submit() {
  if(disposed || !hasValidInput.value || submitting.value) return;
  submitting.value = true;
  const value = isPhone.value ? telInputField.value : identifier.value.trim();
  try {
    const next = await backend.auth.submit({stepId: props.step.stepId, payload: {identifier: value}});
    if(disposed) return;
    if(next?.kind === AuthStepKind.IDENTIFIER && next.error) {
      if(!isPhone.value) {
        invalid.value = true;
        return;
      }
      if(next.error.kind === AuthErrorKind.INVALID_IDENTIFIER) {
        telInputField.input.classList.add('error');
        telInputField.label.textContent = t('Login.PhoneLabelInvalid');
        telInputField.label.style.visibility = 'visible';
        return;
      }
      console.error('auth.submit error:', next.error);
      telInputField.input.classList.remove('error');
      telInputField.label.style.visibility = '';
      telInputField.label.textContent = '';
    }
  } finally {
    if(!disposed) submitting.value = false;
  }
}

function applyDefaultCountry(iso2) {
  if(!iso2 || !countryInputField || !telInputField) return;
  if(!countryInputField.value.length && !telInputField.value.length) {
    countryInputField.selectCountryByIso2(iso2);
  }
}

async function refreshCountriesIfNeeded() {
  try {
    const langPack = commonStateStorage.getFromCache('langPack');
    if(backend.model.auth.needsCountriesRefresh(langPack)) {
      await I18n.getLangPackAndApply(I18n.getLastRequestedLangCode());
      if(!disposed) telInputField?.simulateInputEvent();
    }
  } catch(err) {
    if(!disposed) console.warn('[Auth] countries refresh unavailable', err);
  }
}

watch(() => props.step?.defaultCountryIso2, (iso2) => {
  applyDefaultCountry(iso2);
});

onMounted(() => {
  if(!isPhone.value) {
    if(!IS_TOUCH_SUPPORTED) cancelFocus = focusWhenConnected(identifierInput.value, () => !disposed);
    return;
  }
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
  applyDefaultCountry(props.step?.defaultCountryIso2);
  void refreshCountriesIfNeeded();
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
    div(:class="[mediaStyles.sticker, authStyles.logoContainer]" style="--sticker-size: var(--ds-size-120)")
      svg(:class="authStyles.logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160")
        use(href="#logo")
    div(:class="[mediaStyles.title, 'text-center', 'text-overflow-wrap']") {{ t(isPhone ? 'Login.Title' : 'Login.Identifier.Title') }}
    div(v-if="isPhone" :class="[mediaStyles.subtitle, mediaStyles.secondary, 'text-center']") {{ t('Login.StartText') }}
  form.input-wrapper(@submit.prevent="submit")
    template(v-if="isPhone")
      div(ref="countryMount")
      div(ref="telMount")
    .input-field(v-else)
      input#auth-identifier.input-field-input(
        ref="identifierInput"
        v-model="identifier"
        :type="step.inputKind === 'email' ? 'email' : 'text'"
        autocomplete="username"
        required
        :class="{error: invalid}"
        :aria-invalid="invalid"
        @input="invalid = false"
      )
      .input-field-border
      label.input-field-label(for="auth-identifier") {{ t(invalid ? 'Login.Identifier.Invalid' : step.inputKind === 'email' ? 'Login.Identifier.Email' : 'Login.Identifier.Username') }}
    button.btn-primary.btn-color-primary(type="submit" data-testid="auth-submit" :disabled="!hasValidInput || submitting")
      span {{ nextText }}
      svg.preloader-circular(v-if="submitting" xmlns="http://www.w3.org/2000/svg" viewBox="25 25 50 50")
        circle.preloader-path(cx="50" cy="50" r="20" fill="none" stroke-miterlimit="10")
    AuthLanguageButton(v-if="backend.supports('account.promo')")
  button.btn-primary.btn-secondary.btn-primary-transparent.primary(
    v-if="supportsQr"
    type="button"
    data-testid="auth-qr-button"
    :disabled="submitting"
    @click="void backend.auth.start({method: AuthMethod.QR})"
  ) {{ t('Login.QR.Login') }}
  AuthPasskeyButton(v-if="supportsPasskey" :step="step" :disabled="submitting")
</template>
