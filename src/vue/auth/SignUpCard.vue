<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, onMounted, onUnmounted, ref } from 'vue';
import InputField from '@components/inputField';
import PopupElement from '@components/popups';
import PopupAvatar from '@components/popups/avatar';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import { getIconContent } from '@components/icon';
import { createI18nAdapter } from '@/vue/adapters/i18n';
import { createAdapterLifecycle } from '@/vue/adapters/lifecycle';
import { createManagerAccess } from '@/vue/adapters/managers';
import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';
const props = defineProps({
    spec: { type: Object, required: true }
});
const emit = defineEmits(["navigate", "to-im"]);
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
const firstNameMount = ref(null);
const lastNameMount = ref(null);
const avatarCanvas = ref(null);
const submitting = ref(false);
const signUpKey = ref('StartMessaging');
const fullName = ref('');
const cameraIcon = getIconContent('cameraadd');
let firstNameField;
let lastNameField;
let firstNameListener;
let lastNameListener;
let uploadAvatar;
let disposed = false;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
const title = computed(() => fullName.value || t('YourName'));
function updateFullName() {
    const firstName = (firstNameField === null || firstNameField === void 0 ? void 0 : firstNameField.value.trim()) || '';
    const lastName = (lastNameField === null || lastNameField === void 0 ? void 0 : lastNameField.value.trim()) || '';
    fullName.value = [firstName, lastName].filter(Boolean).join(' ');
}
function openAvatar() {
    if (!avatarCanvas.value)
        return;
    PopupElement.createPopup(PopupAvatar).open(avatarCanvas.value, (upload) => {
        uploadAvatar = upload;
    });
}
function sendAvatar() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!uploadAvatar)
            return;
        const inputFile = yield uploadAvatar();
        yield profileManager.uploadProfilePhoto(inputFile);
    });
}
function submit() {
    return __awaiter(this, void 0, void 0, function* () {
        if (disposed || submitting.value || !firstNameField || !lastNameField)
            return;
        if (firstNameField.input.classList.contains('error') || lastNameField.input.classList.contains('error')) {
            return;
        }
        if (!firstNameField.value.trim()) {
            firstNameField.setError();
            return;
        }
        submitting.value = true;
        signUpKey.value = 'PleaseWait';
        try {
            const response = yield accountManager.signUp({
                phone_number: props.spec.payload.phone_number,
                phone_code_hash: props.spec.payload.phone_code_hash,
                first_name: firstNameField.value.trim(),
                last_name: lastNameField.value.trim()
            });
            if (disposed)
                return;
            if (response._ === 'auth.authorization') {
                try {
                    yield sendAvatar();
                }
                catch (err) {
                    console.warn('[Auth] profile photo upload unavailable', err);
                }
                emit('to-im');
                return;
            }
            signUpKey.value = response._;
        }
        catch (err) {
            if (!disposed) {
                signUpKey.value = (err.type || 'Error.AnError');
            }
        }
        finally {
            if (!disposed)
                submitting.value = false;
        }
    });
}
onMounted(() => {
    var _a, _b;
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
    (_a = firstNameMount.value) === null || _a === void 0 ? void 0 : _a.append(firstNameField.container);
    (_b = lastNameMount.value) === null || _b === void 0 ? void 0 : _b.append(lastNameField.container);
    blurActiveElement();
});
onUnmounted(() => {
    disposed = true;
    i18nLifecycle.dispose();
    firstNameField === null || firstNameField === void 0 ? void 0 : firstNameField.input.removeEventListener('input', firstNameListener);
    lastNameField === null || lastNameField === void 0 ? void 0 : lastNameField.input.removeEventListener('input', lastNameListener);
    firstNameField === null || firstNameField === void 0 ? void 0 : firstNameField.container.remove();
    lastNameField === null || lastNameField === void 0 ? void 0 : lastNameField.container.remove();
});</script>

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
