var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createSignal, onCleanup } from 'solid-js';
import { keepMe } from '@helpers/keepMe';
import { i18n } from '@lib/langPack';
import { usePasscodeActions } from '@lib/passcode/actions';
import { MAX_PASSCODE_LENGTH } from '@lib/passcode/constants';
import SettingsTabLottieAnimation from '@components/settingsTabLottieAnimation';
import { InputFieldTsx } from '@components/inputFieldTsx';
import PasswordInputField from '@components/passwordInputField';
import ripple from '@components/ripple';
import Section from '@components/section';
import { useSuperTab } from '@components/solidJsTabs/superTabProvider';
import Space from '@components/space';
import commonStyles from '@components/sidebarLeft/tabs/passcodeLock/common.module.scss';
keepMe(ripple);
const EnterPasswordTab = () => {
    const [tab] = useSuperTab();
    const actions = usePasscodeActions();
    let inputField;
    const [value, setValue] = createSignal('');
    const [isError, setIsError] = createSignal(false);
    createEffect(() => {
        value();
        setIsError(false);
    });
    setTimeout(() => {
        inputField.input.focus();
    }, 400); // Smaller timeout will make the tab animation jerky
    onCleanup(() => {
        // Just in case
        setValue('');
        inputField.input.value = '';
    });
    const canSubmit = () => value() && value().length <= MAX_PASSCODE_LENGTH;
    let isSubmitting = false;
    function onSubmit(e) {
        return __awaiter(this, void 0, void 0, function* () {
            e.preventDefault();
            if (!canSubmit() || isSubmitting)
                return;
            isSubmitting = true;
            try {
                yield tab.payload.onSubmit(value(), tab, actions);
            }
            catch (_a) {
                setIsError(true);
            }
            finally {
                isSubmitting = false;
            }
        });
    }
    return (<Section caption="PasscodeLock.Notice">
      <SettingsTabLottieAnimation name="UtyanPasscode"/>

      <Space amount="1.125rem"/>

      <form action="" autocomplete="off" onSubmit={onSubmit}>
        <div class={commonStyles.AdditionalPadding}>
          <InputFieldTsx InputFieldClass={PasswordInputField} instanceRef={(ref) => void (inputField = ref)} maxLength={MAX_PASSCODE_LENGTH} autocomplete="off" value={value()} errorLabel={isError() ? 'PasscodeLock.PasscodesDontMatch' : undefined} label={tab.payload.inputLabel} onRawInput={setValue}/>
        </div>

        <Space amount="1rem"/>

        <div class={commonStyles.AdditionalPadding}>
          <button use:ripple type="submit" class="btn-primary btn-color-primary btn-large" disabled={!canSubmit()}>
            {i18n(tab.payload.buttonText)}
          </button>
        </div>
      </form>

      <Space amount="1rem"/>
    </Section>);
};
export default EnterPasswordTab;
