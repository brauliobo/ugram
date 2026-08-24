<script setup lang="ts">
import {computed, onMounted, onUnmounted, ref} from 'vue';

import type {InputFile} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import InputField from '@components/inputField';
import PopupElement from '@components/popups';
import PopupAvatar from '@components/popups/avatar';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import type {CancellablePromise} from '@helpers/cancellablePromise';
import {getIconContent} from '@components/icon';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createManagerAccess} from '@/vue/adapters/managers';
import type {CardSpec} from '@/pages/authFlow';

import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';

type Spec = Extract<CardSpec, {name: 'signUp'}>;

const props = defineProps<{spec: Spec}>();

const emit = defineEmits<{
  navigate: [spec: CardSpec],
  'to-im': []
}>();

const managerAccess = createManagerAccess();
const accountManager = managerAccess.get('appAccountManager');
const profileManager = managerAccess.get('appProfileManager');
const appStateManager = managerAccess.get('appStateManager');
const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const languageVersion = ref(0);

i18nAdapter.subscribe(() => {
  ++languageVersion.value;
}, i18nLifecycle);

const firstNameMount = ref<HTMLDivElement | null>(null);
const lastNameMount = ref<HTMLDivElement | null>(null);
const avatarCanvas = ref<HTMLCanvasElement | null>(null);
const submitting = ref(false);
const signUpKey = ref<LangPackKey>('StartMessaging');
const fullName = ref('');
const cameraIcon = getIconContent('cameraadd');

let firstNameField: InputField;
let lastNameField: InputField;
let firstNameListener: () => void;
let lastNameListener: () => void;
let uploadAvatar: (() => CancellablePromise<InputFile>) | undefined;
let disposed = false;

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const title = computed(() => fullName.value || t('YourName'));

function updateFullName() {
  const firstName = firstNameField?.value.trim() || '';
  const lastName = lastNameField?.value.trim() || '';
  fullName.value = [firstName, lastName].filter(Boolean).join(' ');
}

function openAvatar() {
  if(!avatarCanvas.value) return;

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
  if(disposed || submitting.value || !firstNameField || !lastNameField) return;

  if(firstNameField.input.classList.contains('error') || lastNameField.input.classList.contains('error')) {
    return;
  }

  if(!firstNameField.value.trim()) {
    firstNameField.setError();
    return;
  }

  submitting.value = true;
  signUpKey.value = 'PleaseWait';

  try {
    const response = await accountManager.signUp({
      phone_number: props.spec.payload.phone_number,
      phone_code_hash: props.spec.payload.phone_code_hash,
      first_name: firstNameField.value.trim(),
      last_name: lastNameField.value.trim()
    });

    if(disposed) return;

    if(response._ === 'auth.authorization') {
      try {
        await sendAvatar();
      } catch(err) {
        console.warn('[Auth] profile photo upload unavailable', err);
      }

      emit('to-im');
      return;
    }

    signUpKey.value = response._ as LangPackKey;
  } catch(err) {
    if(!disposed) {
      signUpKey.value = ((err as ApiError).type || 'Error.AnError') as LangPackKey;
    }
  } finally {
    if(!disposed) submitting.value = false;
  }
}

onMounted(() => {
  const authCode = {
    phone_number: props.spec.payload.phone_number,
    phone_code_hash: props.spec.payload.phone_code_hash
  };

  void appStateManager.pushToState('authState', {
    _: 'authStateSignUp',
    authCode
  });

  firstNameField = new InputField({
    label: 'FirstName',
    maxLength: 70
  });
  lastNameField = new InputField({
    label: 'LastName',
    maxLength: 64
  });
  firstNameField.input.dataset.testid = 'auth-sign-up-first-name';
  lastNameField.input.dataset.testid = 'auth-sign-up-last-name';
  firstNameListener = updateFullName;
  lastNameListener = updateFullName;
  firstNameField.input.addEventListener('input', firstNameListener);
  lastNameField.input.addEventListener('input', lastNameListener);
  firstNameMount.value?.append(firstNameField.container);
  lastNameMount.value?.append(lastNameField.container);

  blurActiveElement();
});

onUnmounted(() => {
  disposed = true;
  i18nLifecycle.dispose();
  firstNameField?.input.removeEventListener('input', firstNameListener);
  lastNameField?.input.removeEventListener('input', lastNameListener);
  firstNameField?.container.remove();
  lastNameField?.container.remove();
});
</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pageSignUp]" data-testid="auth-sign-up-card")
  div(:class="mediaStyles.container")
    div(:class="[mediaStyles.sticker, 'avatar-edit']" style="--sticker-size: 120px" data-testid="auth-sign-up-avatar" @click="openAvatar")
      canvas.avatar-edit-canvas(ref="avatarCanvas")
      span.tgico.avatar-edit-icon {{ cameraIcon }}
    div(:class="[mediaStyles.title, 'text-center', 'text-overflow-wrap']" data-testid="auth-sign-up-title") {{ title }}
    div(:class="[mediaStyles.subtitle, 'text-center']") {{ t('Login.Register.Subtitle') }}
  div.input-wrapper
    div(ref="firstNameMount")
    div(ref="lastNameMount")
    button.btn-primary.btn-color-primary(type="button" data-testid="auth-sign-up-submit" :disabled="submitting" @click="submit")
      span {{ t(signUpKey) }}
      svg.preloader-circular(v-if="submitting" xmlns="http://www.w3.org/2000/svg" viewBox="25 25 50 50")
        circle.preloader-path(cx="50" cy="50" r="20" fill="none" stroke-miterlimit="10")
</template>
