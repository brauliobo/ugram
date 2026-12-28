<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import PopupElement from '@components/popups';
import PopupAvatar from '@components/popups/avatar';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import {getIconContent} from '@components/icon';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createManagerAccess} from '@/vue/adapters/managers';
import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';

const props = defineProps({spec: {type: Object, required: true}});
const emit = defineEmits(['to-im']);
const managerAccess = createManagerAccess();
const accountManager = managerAccess.get('appAccountManager');
const profileManager = managerAccess.get('appProfileManager');
const appStateManager = managerAccess.get('appStateManager');
const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const firstName = ref('');
const lastName = ref('');
const firstNameInvalid = ref(false);
const avatarCanvas = ref();
const submitting = ref(false);
const signUpKey = ref('StartMessaging');
const cameraIcon = getIconContent('cameraadd');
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

async function sendAvatar() {
  if(!uploadAvatar) return;
  const inputFile = await uploadAvatar();
  await profileManager.uploadProfilePhoto(inputFile);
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
    const response = await accountManager.signUp({
      phone_number: props.spec.payload.phone_number,
      phone_code_hash: props.spec.payload.phone_code_hash,
      first_name: normalizedFirstName,
      last_name: normalizedLastName
    });
    if(disposed) return;
    if(response._ === 'auth.authorization') {
      try {
        await sendAvatar();
      } catch(error) {
        console.warn('[Auth] profile photo upload unavailable', error);
      }
      if(!disposed) emit('to-im');
      return;
    }
    signUpKey.value = response._;
  } catch(error) {
    if(!disposed) signUpKey.value = error.type || 'Error.AnError';
  } finally {
    if(!disposed) submitting.value = false;
  }
}

onMounted(() => {
  void appStateManager.pushToState('authState', {
    _: 'authStateSignUp',
    authCode: {
      phone_number: props.spec.payload.phone_number,
      phone_code_hash: props.spec.payload.phone_code_hash
    }
  });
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
      span.tgico.avatar-edit-icon(aria-hidden="true") {{ cameraIcon }}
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
