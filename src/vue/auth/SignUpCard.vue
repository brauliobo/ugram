<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import PopupElement from '@components/popups';
import PopupAvatar from '@components/popups/avatar';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import Icon from '@/vue/common/display/Icon.vue';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';

import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';
import backend from '@backend';
import {AuthErrorKind, AuthStepKind} from '@backend/contract/auth';

const props = defineProps({step: {type: Object, required: true}});

const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const firstName = ref('');
const lastName = ref('');
const firstNameInvalid = ref(false);
const avatarCanvas = ref();
const submitting = ref(false);
const signUpKey = ref('StartMessaging');
let uploadAvatar;
let disposed = false;

i18nAdapter.subscribe(() => ++languageVersion.value, i18nLifecycle);

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const title = computed(() => [firstName.value.trim(), lastName.value.trim()].filter(Boolean).join(' ') || t('YourName'));

function openAvatar() {
  if(!avatarCanvas.value || submitting.value) return;
  PopupElement.createPopup(PopupAvatar).open(avatarCanvas.value, (upload) => {
    uploadAvatar = upload;
  });
}

async function submit() {
  if(disposed || submitting.value) return;
  const normalizedFirstName = firstName.value.trim();
  const normalizedLastName = lastName.value.trim();
  if(!normalizedFirstName) {
    firstNameInvalid.value = true;
    return;
  }
  submitting.value = true;
  signUpKey.value = 'PleaseWait';
  try {
    const next = await backend.auth.submit({
      stepId: props.step.stepId,
      payload: {
        firstName: normalizedFirstName,
        lastName: normalizedLastName,
        avatarUpload: uploadAvatar
      }
    });
    if(disposed) return;
    if(next?.kind === AuthStepKind.SIGNUP && next.error) {
      switch(next.error.kind) {
        case AuthErrorKind.INVALID_FIRST_NAME:
          signUpKey.value = 'Login.InvalidFirstName';
          break;
        case AuthErrorKind.INVALID_LAST_NAME:
          signUpKey.value = 'Login.InvalidLastName';
          break;
        case AuthErrorKind.PHONE_FLOOD:
          signUpKey.value = 'PasscodeLock.TooManyAttempts';
          break;
        case AuthErrorKind.CODE_EXPIRED:
          signUpKey.value = 'Login.CodeExpired';
          break;
        case AuthErrorKind.INVALID_CODE:
          signUpKey.value = 'Login.InvalidCode';
          break;
        case AuthErrorKind.IDENTIFIER_OCCUPIED:
          signUpKey.value = 'Login.IdentifierTaken';
          break;
        default:
          signUpKey.value = 'Error.AnError';
          break;
      }
    }
  } finally {
    if(!disposed) submitting.value = false;
  }
}

onMounted(() => {
  blurActiveElement();
});

onBeforeUnmount(() => {
  disposed = true;
  i18nLifecycle.dispose();
});
</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pageSignUp]" data-testid="auth-sign-up-card" :aria-busy="submitting")
  div(:class="mediaStyles.container")
    button.avatar-edit(
      type="button"
      :class="[mediaStyles.sticker, authStyles.avatarButton]"
      style="--sticker-size: var(--ds-size-120)"
      data-testid="auth-sign-up-avatar"
      :aria-label="t('AttachPhoto')"
      :disabled="submitting"
      @click="openAvatar"
    )
      canvas.avatar-edit-canvas(ref="avatarCanvas" aria-hidden="true")
      Icon.avatar-edit-icon(name="cameraadd")
    div(:class="[mediaStyles.title, 'text-center', 'text-overflow-wrap']" data-testid="auth-sign-up-title") {{ title }}
    div(:class="[mediaStyles.subtitle, 'text-center']") {{ t('Login.Register.Subtitle') }}
  form.input-wrapper(novalidate @submit.prevent="submit")
    div.input-field
      input#auth-sign-up-first-name.input-field-input(
        v-model="firstName"
        type="text"
        name="first-name"
        autocomplete="given-name"
        maxlength="70"
        required
        data-testid="auth-sign-up-first-name"
        :class="{error: firstNameInvalid}"
        :aria-invalid="firstNameInvalid"
        @input="firstNameInvalid = false; signUpKey = 'StartMessaging'"
      )
      div.input-field-border
      label.input-field-label(for="auth-sign-up-first-name") {{ t('FirstName') }}
    div.input-field
      input#auth-sign-up-last-name.input-field-input(
        v-model="lastName"
        type="text"
        name="last-name"
        autocomplete="family-name"
        maxlength="64"
        data-testid="auth-sign-up-last-name"
        @input="signUpKey = 'StartMessaging'"
      )
      div.input-field-border
      label.input-field-label(for="auth-sign-up-last-name") {{ t('LastName') }}
    button.btn-primary.btn-color-primary(type="submit" data-testid="auth-sign-up-submit" :disabled="submitting")
      span {{ t(signUpKey) }}
      svg.preloader-circular(v-if="submitting" xmlns="http://www.w3.org/2000/svg" viewBox="25 25 50 50" aria-hidden="true")
        circle.preloader-path(cx="50" cy="50" r="20" fill="none" stroke-miterlimit="10")
</template>
