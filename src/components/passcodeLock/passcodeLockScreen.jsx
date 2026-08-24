var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createResource, on, onCleanup, onMount } from 'solid-js';
import { createMutable } from 'solid-js/store';
import { animateValue } from '@helpers/animateValue';
import { getAppWindow } from '@helpers/appWindow';
import focusInput from '@helpers/dom/focusInput';
import { keepMe } from '@helpers/keepMe';
import pause from '@helpers/schedulers/pause';
import throttle from '@helpers/schedulers/throttle';
import AccountController from '@lib/accounts/accountController';
import commonStateStorage from '@lib/commonStateStorage';
import { i18n } from '@lib/langPack';
import { usePasscodeActions } from '@lib/passcode/actions';
import { MAX_PASSCODE_LENGTH } from '@lib/passcode/constants';
import { useLockScreenHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import ripple from '@components/ripple';
import Space from '@components/space';
import Background from '@components/passcodeLock/background';
import styles from '@components/passcodeLock/passcodeLockScreen.module.scss';
import PasswordMonkeyTsx from '@components/passcodeLock/passwordMonkeyTsx';
import SimplePopup from '@components/passcodeLock/simplePopup';
keepMe(ripple);
const MAX_ATTEMPTS = 5;
const MAX_ATTEMPTS_TIMEOUT_SEC = 60;
const PasscodeLockScreen = (props) => {
    let container;
    let passwordInputField;
    let passwordMonkeyContainer;
    let attempts = 0;
    const { isMyPasscode, unlockWithPasscode } = usePasscodeActions();
    const { InputFieldTsx, PasswordInputField, apiManagerProxy } = useLockScreenHotReloadGuard();
    const store = createMutable({
        isMonkeyHidden: !!props.fromLockIcon,
        isError: false,
        tooManyAttempts: false,
        passcode: '',
        isLogoutPopupOpen: false
    });
    const [totalAccounts] = createResource(() => AccountController.getUnencryptedTotalAccounts());
    onMount(() => {
        attempts = 0;
        const lockIcon = props.fromLockIcon;
        if (lockIcon)
            (() => __awaiter(void 0, void 0, void 0, function* () {
                var _a;
                const lockIconRect = lockIcon.getBoundingClientRect();
                const rect = passwordMonkeyContainer.getBoundingClientRect();
                lockIcon.style.setProperty('--x', (rect.left + (rect.width / 2)) + 'px');
                lockIcon.style.setProperty('--y', (rect.top + (rect.height / 2)) + 'px');
                lockIcon.style.setProperty('--scale', (rect.width / lockIconRect.width) + '');
                lockIcon.classList.add('passcode-lock-screen__animated-lock-icon--shift-body');
                yield pause(500);
                lockIcon.classList.add('passcode-lock-screen__animated-lock-icon--disappear');
                store.isMonkeyHidden = false;
                yield pause(400);
                lockIcon.remove();
                (_a = props.onAnimationEnd) === null || _a === void 0 ? void 0 : _a.call(props);
            }))();
        const listener = (e) => {
            const doc = getAppWindow().document; // active window (the PiP doc when popped out)
            if (doc.activeElement && doc.activeElement.tagName === 'INPUT')
                return;
            focusInput(passwordInputField.input, e);
        };
        getAppWindow().document.addEventListener('keydown', listener);
        onCleanup(() => {
            getAppWindow().document.removeEventListener('keydown', listener);
        });
    });
    let cancelAnimation;
    function rotateBackgroundGradient() {
        cancelAnimation === null || cancelAnimation === void 0 ? void 0 : cancelAnimation();
        if (store.gradientRenderer) {
            let progress = 0;
            cancelAnimation = animateValue(0, 1, 200, (p) => progress = p);
            store.gradientRenderer.toNextPosition(() => progress);
        }
    }
    const rotateBackgroundGradientThrottled = throttle(rotateBackgroundGradient, 100, true);
    createEffect(on(() => store.passcode, () => {
        rotateBackgroundGradientThrottled();
        store.isError = false;
        store.tooManyAttempts = false;
    }));
    onCleanup(() => {
        store.passcode = '';
        passwordInputField.input.value = '';
    });
    const canSubmit = () => !!store.passcode && store.passcode.length <= MAX_PASSCODE_LENGTH;
    const canAttempt = () => __awaiter(void 0, void 0, void 0, function* () {
        var _a;
        const settings = structuredClone(yield commonStateStorage.get('settings', false));
        const canAttemptAgainOn = (_a = settings === null || settings === void 0 ? void 0 : settings.passcode) === null || _a === void 0 ? void 0 : _a.canAttemptAgainOn;
        if (!canAttemptAgainOn)
            return true;
        if (canAttemptAgainOn > Date.now())
            return false;
        store.tooManyAttempts = false;
        attempts = 0;
        settings.passcode.canAttemptAgainOn = null;
        commonStateStorage.set({ settings });
        return true;
    });
    let isSubmiting = false;
    const onSubmit = (e) => __awaiter(void 0, void 0, void 0, function* () {
        e === null || e === void 0 ? void 0 : e.preventDefault();
        if (isSubmiting)
            return;
        isSubmiting = true;
        try {
            if (!(yield canAttempt())) {
                store.tooManyAttempts = true;
            }
            else if (canSubmit() && (yield isMyPasscode(store.passcode))) {
                yield unlockWithPasscode(store.passcode);
                props.onUnlock();
            }
            else {
                attempts++;
                store.isError = true;
                if (attempts > MAX_ATTEMPTS) {
                    store.tooManyAttempts = true;
                    const settings = structuredClone(yield commonStateStorage.get('settings', false));
                    settings.passcode.canAttemptAgainOn = Date.now() + MAX_ATTEMPTS_TIMEOUT_SEC * 1000;
                    yield commonStateStorage.set({ settings });
                }
            }
        }
        catch (_a) {
            store.isError = true;
        }
        finally {
            isSubmiting = false;
        }
    });
    const input = (<InputFieldTsx InputFieldClass={PasswordInputField} instanceRef={(value) => void (passwordInputField = value)} class={styles.Input} value={store.passcode} onRawInput={(value) => void (store.passcode = value)} label="PasscodeLock.EnterYourPasscode" errorLabel={store.tooManyAttempts ?
            'PasscodeLock.TooManyAttempts' :
            store.isError ?
                'PasscodeLock.WrongPasscode' :
                undefined} maxLength={MAX_PASSCODE_LENGTH}/>);
    return (<div ref={container} class={styles.Container}>
      <Background gradientRendererRef={(value) => void (store.gradientRenderer = value)}/>
      <div class={styles.Card}>
        <PasswordMonkeyTsx hidden={store.isMonkeyHidden} ref={passwordMonkeyContainer} passwordInputField={passwordInputField}/>
        <Space amount="1.125rem"/>
        <form action="" onSubmit={onSubmit}>
          {input}
          <Space amount="1rem"/>
          <button type='button' onMouseDown={() => {
            onSubmit();
        }} class={`btn-primary btn-color-primary btn-large ${styles.SubmitButton}`} disabled={!store.passcode}>
            {i18n('PasscodeLock.Proceed')}
          </button>
          <button hidden style={{ visibility: 'hidden', height: '0', width: '0' }} type='submit'/>
        </form>
        <Space amount="1.625rem"/>
        <div class={styles.Description}>
          {i18n(totalAccounts() > 1 ? // Gonna be `false` when undefined
            'PasscodeLock.ForgotPasscode.MultipleAccounts' :
            'PasscodeLock.ForgotPasscode.OneAccount', [
            <button class={styles.LogoutButton} onClick={() => {
                    store.isLogoutPopupOpen = true;
                }}/>
        ])}
        </div>
      </div>

      <SimplePopup visible={store.isLogoutPopupOpen} title={i18n('LogOut')} description={i18n('PasscodeLock.LogoutPopup.Description')} confirmButtonContent={i18n('LogOut')} onConfirm={() => {
            apiManagerProxy.invokeVoid('forceLogout', undefined);
            // store.isLogoutPopupOpen = false
        }} onClose={() => void (store.isLogoutPopupOpen = false)}/>
    </div>);
};
export default PasscodeLockScreen;
