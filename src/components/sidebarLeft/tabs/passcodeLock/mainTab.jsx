var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createResource, createSignal, onCleanup, Show } from 'solid-js';
import { IS_MOBILE } from '@environment/userAgent';
import { keepMe } from '@helpers/keepMe';
import ListenerSetter from '@helpers/listenerSetter';
import { joinDeepPath } from '@helpers/object/setDeepProperty';
import { i18n } from '@lib/langPack';
import { usePasscodeActions } from '@lib/passcode/actions';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import SettingsTabLottieAnimation from '@components/settingsTabLottieAnimation';
import ripple from '@components/ripple';
import Section from '@components/section';
import { usePromiseCollector } from '@components/solidJsTabs/promiseCollector';
import { useSuperTab } from '@components/solidJsTabs/superTabProvider';
import Space from '@components/space';
import StaticSwitch from '@components/staticSwitch';
import commonStyles from '@components/sidebarLeft/tabs/passcodeLock/common.module.scss';
import InlineSelect from '@components/sidebarLeft/tabs/passcodeLock/inlineSelect';
import styles from '@components/sidebarLeft/tabs/passcodeLock/mainTab.module.scss';
import ShortcutBuilder from '@components/sidebarLeft/tabs/passcodeLock/shortcutBuilder';
keepMe(ripple);
const getHintParams = (tab, title) => ({
    appendTo: tab.scrollable.container,
    duration: 2500,
    from: 'bottom',
    textElement: i18n(title),
    icon: 'premium_lock',
    class: styles.Hint,
    canCloseOnPeerChange: false
});
const MainTab = () => {
    const { rootScope } = useHotReloadGuard();
    const promiseCollector = usePromiseCollector();
    const [enabled, { mutate: mutateEnabled }] = createResource(() => {
        const promise = rootScope.managers.appStateManager.getState().then(state => { var _a, _b; return ((_b = (_a = state.settings) === null || _a === void 0 ? void 0 : _a.passcode) === null || _b === void 0 ? void 0 : _b.enabled) || false; });
        promiseCollector.collect(promise);
        return promise;
    });
    const [isDisabling, setIsDisabling] = createSignal(false);
    const listenerSetter = new ListenerSetter();
    listenerSetter.add(rootScope)('settings_updated', ({ key, value }) => {
        if (key === joinDeepPath('settings', 'passcode', 'enabled')) {
            mutateEnabled(value);
        }
    });
    onCleanup(() => {
        listenerSetter.removeAll();
    });
    return (<Show when={enabled.state === 'ready'}>
      {enabled() || isDisabling() ?
            <PasscodeSetContent onDisable={() => setIsDisabling(true)}/> :
            <NoPasscodeContent />}
    </Show>);
};
const NoPasscodeContent = () => {
    const [tab, { AppPasscodeEnterPasswordTab, AppPasscodeLockTab }] = useSuperTab();
    const { enablePasscode } = usePasscodeActions();
    const { setQuizHint } = useHotReloadGuard();
    const onEnable = () => {
        tab.slider.createTab(AppPasscodeEnterPasswordTab)
            .open({
            onSubmit: (passcode) => {
                onSecondStep(passcode);
                passcode = '';
            },
            buttonText: 'PasscodeLock.Next',
            inputLabel: 'PasscodeLock.EnterAPasscode'
        });
    };
    const onSecondStep = (firstPasscode) => {
        tab.slider.createTab(AppPasscodeEnterPasswordTab)
            .open({
            onSubmit: (passcode, otherTab) => __awaiter(void 0, void 0, void 0, function* () {
                if (passcode !== firstPasscode)
                    throw {};
                yield enablePasscode(passcode);
                passcode = '';
                otherTab.slider.sliceTabsUntilTab(AppPasscodeLockTab, otherTab);
                otherTab.close();
                setQuizHint(getHintParams(tab, 'PasscodeLock.PasscodeHasBeenSet'));
            }),
            buttonText: 'PasscodeLock.SetPasscode',
            inputLabel: 'PasscodeLock.ReEnterPasscode'
        });
    };
    return (<Section caption="PasscodeLock.Notice">
      <SettingsTabLottieAnimation name="UtyanPasscode"/>

      <div class={styles.MainDescription}>{i18n('PasscodeLock.Description')}</div>

      <Space amount="0.5rem"/>

      <div class={commonStyles.AdditionalPadding}>
        <button use:ripple class="btn-primary btn-color-primary btn-large" onClick={onEnable}>
          {i18n('PasscodeLock.TurnOn')}
        </button>
      </div>

      <Space amount="1rem"/>
    </Section>);
};
const PasscodeSetContent = (props) => {
    const [tab, { AppPasscodeEnterPasswordTab, AppPasscodeLockTab, AppPrivacyAndSecurityTab }] = useSuperTab();
    const { disablePasscode, changePasscode } = usePasscodeActions();
    const { rootScope, setQuizHint, Row, useAppSettings, confirmationPopup } = useHotReloadGuard();
    const [, setAppSettings] = useAppSettings();
    const options = [
        { value: 0, label: () => i18n('PasscodeLock.Disabled') },
        { value: 1, label: () => i18n('MinutesShort', [1]) },
        { value: 5, label: () => i18n('MinutesShort', [5]) },
        { value: 10, label: () => i18n('MinutesShort', [10]) },
        { value: 15, label: () => i18n('MinutesShort', [15]) },
        { value: 30, label: () => i18n('MinutesShort', [30]) }
    ];
    const [autoCloseRowEl, setAutoCloseRowEl] = createSignal();
    const [isOpen, setIsOpen] = createSignal(false);
    const [lockTimeout, { mutate: mutateLockTimeout }] = createResource(() => rootScope.managers.appStateManager.getState().then(state => { var _a, _b; return ((_b = (_a = state === null || state === void 0 ? void 0 : state.settings) === null || _a === void 0 ? void 0 : _a.passcode) === null || _b === void 0 ? void 0 : _b.autoLockTimeoutMins) || 0; }));
    const [shortcutEnabled, { mutate: mutateShortcutEnabled }] = createResource(() => rootScope.managers.appStateManager.getState().then(state => { var _a, _b; return ((_b = (_a = state === null || state === void 0 ? void 0 : state.settings) === null || _a === void 0 ? void 0 : _a.passcode) === null || _b === void 0 ? void 0 : _b.lockShortcutEnabled) || false; }));
    const [shortcutKeys, { mutate: mutateShortcutKeys }] = createResource(() => rootScope.managers.appStateManager.getState().then(state => { var _a, _b; return ((_b = (_a = state === null || state === void 0 ? void 0 : state.settings) === null || _a === void 0 ? void 0 : _a.passcode) === null || _b === void 0 ? void 0 : _b.lockShortcut) || []; }));
    const listenerSetter = new ListenerSetter();
    listenerSetter.add(rootScope)('settings_updated', ({ key, value }) => {
        if (key === joinDeepPath('settings', 'passcode', 'lockShortcut')) {
            mutateShortcutKeys(value);
        }
        else if (key === joinDeepPath('settings', 'passcode', 'lockShortcutEnabled')) {
            mutateShortcutEnabled(value);
        }
        else if (key === joinDeepPath('settings', 'passcode', 'autoLockTimeoutMins')) {
            mutateLockTimeout(value);
        }
    });
    function setShortcutKeys(value) {
        mutateShortcutKeys(value);
        setAppSettings('passcode', 'lockShortcut', value);
    }
    function setShortcutEnabled(value) {
        mutateShortcutEnabled(value);
        setAppSettings('passcode', 'lockShortcutEnabled', value);
    }
    function setLockTimeout(value) {
        mutateLockTimeout(value);
        setAppSettings('passcode', 'autoLockTimeoutMins', value);
    }
    onCleanup(() => {
        listenerSetter.removeAll();
    });
    const canShowShortcut = () => !IS_MOBILE && shortcutKeys.state === 'ready' && shortcutEnabled.state === 'ready';
    const onPasscodeChange = () => {
        tab.slider.createTab(AppPasscodeEnterPasswordTab)
            .open({
            onSubmit: (passcode) => {
                onChangeSecondStep(passcode);
                passcode = ''; // forget
            },
            buttonText: 'PasscodeLock.Next',
            inputLabel: 'PasscodeLock.EnterAPasscode'
        }, 'PasscodeLock.EnterANewPasscode');
    };
    const onChangeSecondStep = (firstPasscode) => {
        tab.slider.createTab(AppPasscodeEnterPasswordTab)
            .open({
            onSubmit: (passcode, otherTab) => __awaiter(void 0, void 0, void 0, function* () {
                if (passcode !== firstPasscode)
                    throw {};
                yield changePasscode(passcode);
                passcode = ''; // forget
                otherTab.slider.sliceTabsUntilTab(AppPasscodeLockTab, otherTab);
                otherTab.close();
                setQuizHint(getHintParams(tab, 'PasscodeLock.PasscodeHasBeenChanged'));
            }),
            buttonText: 'PasscodeLock.SetPasscode',
            inputLabel: 'PasscodeLock.ReEnterPasscode'
        }, 'PasscodeLock.ReEnterPasscode');
    };
    const onDisable = () => {
        confirmationPopup({
            title: i18n('PasscodeLock.TurnOff.Title'),
            description: i18n('PasscodeLock.TurnOff.Description'),
            button: {
                text: i18n('PasscodeLock.TurnOff'),
                isDanger: true
            }
        })
            .then(() => __awaiter(void 0, void 0, void 0, function* () {
            props.onDisable();
            yield disablePasscode();
            tab.close();
            setQuizHint(getHintParams(tab.slider.getTab(AppPrivacyAndSecurityTab), 'PasscodeLock.PasscodeHasBeenDisabled'));
        }))
            .catch(() => { });
    };
    const caption = (<>
      {i18n('PasscodeLock.Description')}
      <Space amount="1rem"/>
      {i18n('PasscodeLock.Notice')}
    </>);
    return (<>
      <Section class={styles.FirstSection} caption={caption}>
        <SettingsTabLottieAnimation name="UtyanPasscode"/>

        <Space amount="1.125rem"/>

        <Row clickable={onDisable}>
          <Row.Icon icon="lockoff"/>
          <Row.Title>{i18n('PasscodeLock.TurnOff.Title')}</Row.Title>
        </Row>
        <Row clickable={onPasscodeChange}>
          <Row.Icon icon="key"/>
          <Row.Title>{i18n('PasscodeLock.ChangePasscode')}</Row.Title>
        </Row>
      </Section>

      <Section caption={canShowShortcut() ? 'PasscodeLock.LockShortcutDescription' : undefined}>
        <Show when={lockTimeout.state === 'ready'}>
          <Row ref={setAutoCloseRowEl} class={styles.Row} clickable={() => {
            setIsOpen(true);
        }}>
            <Row.Title>{i18n('PasscodeLock.AutoLock')}</Row.Title>
            <Row.RightContent>
              <InlineSelect value={lockTimeout()} onClose={() => setIsOpen(false)} options={options} onChange={setLockTimeout} isOpen={isOpen()} parent={autoCloseRowEl()}/>
            </Row.RightContent>
          </Row>
        </Show>
        <Show when={canShowShortcut()}>
          <Row class={styles.Row} clickable={(e) => {
            setShortcutEnabled(!shortcutEnabled());
        }}>
            <Row.Title>{i18n('PasscodeLock.EnableLockShortcut')}</Row.Title>
            <Row.RightContent>
              <StaticSwitch checked={shortcutEnabled()}/>
            </Row.RightContent>
          </Row>
          <div class={styles.ShortcutBuilderRow} classList={{ [styles.collapsed]: !shortcutEnabled() }}>
            <ShortcutBuilder class={styles.ShortcutBuilderRowChild} value={shortcutKeys() || []} onChange={setShortcutKeys} key="L"/>
          </div>
        </Show>
      </Section>

    </>);
};
export default MainTab;
