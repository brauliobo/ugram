<script setup lang="ts">
import {computed, onMounted, onUnmounted, ref} from 'vue';

import type {AuthPasskeyLoginOptions, InputPasskeyResponse, LangPackString} from '@layer';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import {getInputPasskeyCredential} from '@appManagers/utils/account/getInputPasskeyResponse';
import focusWhenConnected from '@helpers/dom/focusWhenConnected';
import loadFonts from '@helpers/dom/loadFonts';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import commonStateStorage from '@lib/commonStateStorage';
import I18n from '@lib/langPack';
import lottieLoader from '@lib/lottie/lottieLoader';
import AccountController from '@lib/accounts/accountController';
import {changeAccount} from '@lib/accounts/changeAccount';
import type {ActiveAccountNumber} from '@lib/accounts/types';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createManagerAccess} from '@/vue/adapters/managers';
import CountryInputField from '@components/countryInputField';
import TelInputField from '@components/telInputField';
import {toastNew} from '@components/toast';
import type {HelpCountry, HelpCountryCode} from '@layer';
import type {TrueDcId} from '@types';

import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';
import type {CardSpec} from '@/pages/authFlow';

const LANGUAGE_KEY = 'Login.ContinueOnLanguage';

let suggestedLanguageApplied = false;
let passkeyOptionsPromise: Promise<[TrueDcId, AuthPasskeyLoginOptions]>;

const emit = defineEmits<{
  navigate: [spec: CardSpec],
  'to-im': []
}>();

const managerAccess = createManagerAccess();
const accountManager = managerAccess.get('appAccountManager');
const appStateManager = managerAccess.get('appStateManager');
const langPackManager = managerAccess.get('appLangPackManager');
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
const languageVisible = ref(false);
const languageSubmitting = ref(false);
const languageText = ref('');
const passkeyVisible = ref(false);
const passkeySubmitting = ref(false);

let countryInputField: CountryInputField;
let telInputField: TelInputField;
let telKeypressHandler: (event: KeyboardEvent) => void;
let cancelFocus: (() => void) | undefined;
let disposed = false;
let suggestedLanguageCode: string;
let passkeyOptionJSON: string;
let passkeyInitDcId: TrueDcId;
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

function formatSuggestedText(strings: LangPackString[]) {
  const backup: LangPackString[] = [];
  strings.forEach((string) => {
    const backupString = I18n.strings.get(string.key as any);
    if(!backupString) return;
    backup.push(backupString);
    I18n.strings.set(string.key as any, string);
  });

  const text = I18n.format(LANGUAGE_KEY as any, true);
  backup.forEach((string) => I18n.strings.set(string.key as any, string));
  return text;
}

async function loadSuggestedLanguage() {
  if(disposed || suggestedLanguageApplied) return;

  try {
    const code = await accountManager.getSuggestedLanguageCode();
    if(disposed || !code || code === I18n.getLastRequestedLangCode()) return;

    const [strings] = await Promise.all([
      langPackManager.getStrings(code, [LANGUAGE_KEY]),
      I18n.getCacheLangPackAndApply()
    ]);
    if(disposed) return;

    suggestedLanguageCode = code;
    const text = formatSuggestedText(strings);
    await loadFonts({text: [text]});
    if(disposed) return;

    languageText.value = text;
    languageVisible.value = true;
  } catch(err) {
    if(!disposed) console.warn('[Auth] suggested language unavailable', err);
  }
}

async function applySuggestedLanguage() {
  if(!suggestedLanguageCode || languageSubmitting.value) return;

  suggestedLanguageApplied = true;
  languageSubmitting.value = true;
  try {
    await I18n.getLangPackAndApply(suggestedLanguageCode);
    languageVisible.value = false;
  } finally {
    if(!disposed) languageSubmitting.value = false;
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

async function loadPasskey() {
  if(!IS_WEB_AUTHN_SUPPORTED || disposed) return;

  try {
    passkeyOptionsPromise ||= accountManager.getPasskeyLoginOptions();
    const [dcId, passkeyLoginOptions] = await passkeyOptionsPromise;
    if(disposed) return;

    passkeyInitDcId = dcId || undefined;
    passkeyOptionJSON = passkeyLoginOptions.options.data;
    passkeyVisible.value = true;
  } catch(err) {
    if(!disposed) console.warn('[Auth] passkey login unavailable', err);
  }
}

async function onPasskey() {
  if(!passkeyOptionJSON || passkeySubmitting.value) return;

  passkeySubmitting.value = true;
  try {
    const userIds = await AccountController.getUserIds();
    const credential = await navigator.credentials.get({
      publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(JSON.parse(passkeyOptionJSON).publicKey)
    });
    if(!credential) throw new Error('Passkey credential was not returned');

    const inputPasskeyCredential = getInputPasskeyCredential(credential as PublicKeyCredential);
    const [dcId, userId] = (inputPasskeyCredential.response as InputPasskeyResponse.inputPasskeyResponseLogin)
    .user_handle.split(':').map((value) => parseInt(value));

    const existingIndex = userIds.indexOf(userId);
    if(existingIndex !== -1) {
      changeAccount(existingIndex + 1 as ActiveAccountNumber);
      return;
    }

    await accountManager.setPasskeyLoginBaseDcId(dcId as TrueDcId);
    await accountManager.finishPasskeyLogin(
      inputPasskeyCredential,
      passkeyInitDcId === dcId ? undefined : passkeyInitDcId
    );
    emit('to-im');
  } catch(err) {
    if((err as ApiError).type === 'SESSION_PASSWORD_NEEDED') {
      emit('navigate', {name: 'password'});
      return;
    }

    toastNew({langPackKey: (err as ApiError).type === 'PASSKEY_CREDENTIAL_NOT_FOUND' ?
      'Login.Passkey.Error.NotFound' : 'Login.Passkey.Error'});
    passkeyOptionsPromise = undefined;
    await loadPasskey();
  } finally {
    if(!disposed) passkeySubmitting.value = false;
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
  void loadSuggestedLanguage();
  void loadPasskey();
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
    button.btn-primary.btn-secondary.btn-primary-transparent.primary(type="button" data-testid="auth-language-control" :disabled="languageSubmitting" v-show="languageVisible" @click="applySuggestedLanguage")
      span {{ languageText }}
      svg.preloader-circular(v-if="languageSubmitting" xmlns="http://www.w3.org/2000/svg" viewBox="25 25 50 50")
        circle.preloader-path(cx="50" cy="50" r="20" fill="none" stroke-miterlimit="10")
  button.btn-primary.btn-secondary.btn-primary-transparent.primary(type="button" data-testid="auth-qr-button" :disabled="submitting" @click="emit('navigate', {name: 'signQR'})") {{ t('Login.QR.Login') }}
  button.btn-primary.btn-secondary.btn-primary-transparent.primary(type="button" data-testid="auth-passkey-button" :disabled="submitting || passkeySubmitting" v-if="passkeyVisible" @click="onPasskey") {{ t('Login.Passkey') }}
</template>
