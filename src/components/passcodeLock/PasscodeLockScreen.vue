<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getAppWindow} from '@helpers/appWindow';
import pause from '@helpers/schedulers/pause';
import AccountController from '@lib/accounts/accountController';
import apiManagerProxy from '@lib/apiManagerProxy';
import commonStateStorage from '@lib/commonStateStorage';
import {i18n} from '@lib/langPack';
import {MAX_PASSCODE_LENGTH} from '@lib/passcode/constants';
import PasscodeBackground from '@components/passcodeLock/PasscodeBackground.vue';
import PasswordMonkey from '@components/passcodeLock/PasswordMonkey.vue';
import SimplePopup from '@components/passcodeLock/SimplePopup.vue';
import {createPasscodeLockScreenActions} from '@components/passcodeLock/passcodeLockScreenActions';
import {createPasscodeLockScreenController} from '@components/passcodeLock/passcodeLockScreenModel';
import Button from '@/vue/common/buttons/Button.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';

const props = defineProps({
  actions: {type: Object, required: false},
  apiManager: {type: Object, default: () => apiManagerProxy},
  backgroundThemeSource: {type: Object, required: false},
  fromLockIcon: {type: null, required: false},
  getTotalAccounts: {type: Function, default: () => AccountController.getUnencryptedTotalAccounts()},
  onAnimationEnd: {type: Function, required: false},
  onUnlock: {type: Function, required: true},
  storage: {type: Object, default: () => commonStateStorage}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const background = shallowRef();
const description = shallowRef();
const input = shallowRef();
const monkey = shallowRef();
const monkeyHidden = ref(!!props.fromLockIcon);
const passwordVisible = ref(false);
const state = shallowRef();
const actions = props.actions || createPasscodeLockScreenActions({apiManagerProxy: props.apiManager});
const controller = createPasscodeLockScreenController({
  actions,
  getTotalAccounts: props.getTotalAccounts,
  now: () => Date.now(),
  onInput: () => background.value?.rotate(),
  onUnlock: props.onUnlock,
  storage: props.storage
});
state.value = controller.getState();
const canSubmit = computed(() => !!state.value.passcode && state.value.passcode.length <= MAX_PASSCODE_LENGTH);
const t = (key, args) => {
  languageVersion.value;
  return i18nAdapter.t(key, args);
};

function updatePasscode(value) {
  controller.setPasscode(value);
}

function focusFromKeyboard(event) {
  if(event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
  const active = getAppWindow().document.activeElement;
  if(active?.tagName === 'INPUT' || active?.tagName === 'TEXTAREA') return;
  if(event.key.length === 1) input.value?.focus();
}

function renderLogoutDescription() {
  if(!description.value) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'passcode-lock-logout-btn';
  button.addEventListener('click', () => controller.setLogoutOpen(true));
  const key = state.value.totalAccounts > 1 ?
    'PasscodeLock.ForgotPasscode.MultipleAccounts' :
    'PasscodeLock.ForgotPasscode.OneAccount';
  description.value.replaceChildren(i18n(key, [button]));
}

async function animateFromLockIcon() {
  const lockIcon = props.fromLockIcon;
  const monkeyElement = monkey.value?.getElement?.();
  if(!lockIcon || !monkeyElement) return;
  const lockRect = lockIcon.getBoundingClientRect();
  const monkeyRect = monkeyElement.getBoundingClientRect();
  lockIcon.style.setProperty('--x', `${monkeyRect.left + monkeyRect.width / 2}px`);
  lockIcon.style.setProperty('--y', `${monkeyRect.top + monkeyRect.height / 2}px`);
  lockIcon.style.setProperty('--scale', `${monkeyRect.width / lockRect.width}`);
  lockIcon.classList.add('passcode-lock-screen__animated-lock-icon--shift-body');
  await pause(500);
  lockIcon.classList.add('passcode-lock-screen__animated-lock-icon--disappear');
  monkeyHidden.value = false;
  await pause(400);
  lockIcon.remove();
  props.onAnimationEnd?.();
}

onMounted(async() => {
  lifecycle.onDispose(controller.subscribe((nextState) => {
    state.value = nextState;
    renderLogoutDescription();
  }));
  i18nAdapter.subscribe(() => {
    ++languageVersion.value;
    renderLogoutDescription();
  }, lifecycle);
  getAppWindow().document.addEventListener('keydown', focusFromKeyboard);
  await controller.load();
  await nextTick();
  renderLogoutDescription();
  input.value?.focus();
  void animateFromLockIcon();
});

onBeforeUnmount(() => {
  getAppWindow().document.removeEventListener('keydown', focusFromKeyboard);
  if(input.value?.inputEl) input.value.inputEl.value = '';
  controller.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
.passcode-lock-screen(data-testid="passcode-lock-screen")
  PasscodeBackground(ref="background" :theme-source="backgroundThemeSource")
  Stack.passcode-lock-card(direction="column" gap="lg")
    PasswordMonkey(ref="monkey" :hidden="monkeyHidden" :visible="passwordVisible")
    h1.passcode-lock-title {{ t('PasscodeLock.EnterYourPasscode') }}
    form(autocomplete="off" @submit.prevent="controller.submit")
      Stack(direction="column" gap="lg")
        .passcode-lock-field-wrap
          input.stealthy(type="password" tabindex="-1" aria-hidden="true" autocomplete="off")
          TextField.passcode-lock-input(
            ref="input"
            variant="outlined"
            input-id="passcode-lock-input"
            input-test-id="passcode-lock-input"
            name="notsearch_password"
            autocomplete="off"
            required
            :label="t('PasscodeLock.EnterYourPasscode')"
            :type="passwordVisible ? 'text' : 'password'"
            :maxlength="MAX_PASSCODE_LENGTH"
            :model-value="state.passcode"
            :class="{'is-invalid': !!state.error}"
            @update:model-value="updatePasscode"
          )
            template(#trailing="")
              Button.passcode-lock-visibility(
                variant="subtle"
                size="sm"
                icon-only
                :icon="passwordVisible ? 'eye2' : 'eye1'"
                icon-size="lg"
                test-id="passcode-lock-visibility"
                :aria-label="t('PasscodeLock.EnterYourPasscode')"
                :aria-pressed="passwordVisible"
                @click="passwordVisible = !passwordVisible"
              )
          input.stealthy(type="password" tabindex="-1" aria-hidden="true" autocomplete="off")
          StateBlock#passcode-lock-error.passcode-error(
            v-if="state.error"
            kind="error"
            compact
            :message="t(state.error)"
          )
        Button.passcode-lock-submit(
          type="submit"
          variant="primary"
          size="lg"
          full-width
          test-id="passcode-lock-submit"
          :disabled="!canSubmit || state.submitting"
        ) {{ t('PasscodeLock.Proceed') }}
    .passcode-lock-description(ref="description")
  SimplePopup(
    :visible="state.logoutOpen"
    :title="t('LogOut')"
    :description="t('PasscodeLock.LogoutPopup.Description')"
    :confirm-button-content="t('LogOut')"
    @close="controller.setLogoutOpen(false)"
    @confirm="apiManager.invokeVoid('forceLogout', undefined)"
  )
</template>

<style scoped lang="scss">
@use '../../scss/variables' as *;
@use '../../scss/mixins' as *;

.passcode-lock-screen {
  position: relative;
  height: 100%;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--surface-color);
}

.passcode-lock-card {
  z-index: 1;
  width: var(--ds-size-320);
  max-width: 100%;
  padding: var(--ds-space-4) var(--ds-space-6);
  border-radius: var(--ds-radius-2xl);
  background-color: var(--surface-color);

  @include respond-to(handhelds) {
    width: 100%;
  }
}

.passcode-lock-title {
  margin: 0;
  color: var(--primary-text-color);
  font-size: var(--font-size-title, var(--ds-text-xl-lg));
  font-weight: var(--font-weight-medium, var(--ds-weight-medium));
  line-height: var(--ds-leading-ratio-snug);
  text-align: center;
}

.passcode-lock-input :deep(.ds-text-field__control) {
  min-height: var(--ds-space-12);
}

.passcode-lock-submit {
  height: var(--ds-space-12);
}

.passcode-lock-description {
  margin-top: var(--ds-space-2);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-relaxed);
  color: var(--secondary-text-color);
  padding: 0 var(--ds-space-2);
}

:deep(.passcode-lock-logout-btn) {
  position: relative;
  color: inherit;
  text-decoration: underline;
  transition: color var(--ds-duration-xs);

  &:hover {
    color: hsl(from currentColor h s calc(l - 15));
  }

  :global(.is-mobile) &::before {
    content: '';
    position: absolute;
    left: calc(var(--ds-space-2) * -1);
    right: calc(var(--ds-space-2) * -1);
    top: calc(var(--ds-space-2) * -1);
    bottom: calc(var(--ds-space-2) * -1);
  }
}

.passcode-error {
  padding: var(--ds-space-1-5) 0 0;
  align-items: flex-start;
  text-align: start;
}
</style>
