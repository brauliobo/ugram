var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import anchorCallback from '@helpers/dom/anchorCallback';
import cancelEvent from '@helpers/dom/cancelEvent';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { randomLong } from '@helpers/random';
import { i18n, join, _i18n } from '@lib/langPack';
import rootScope from '@lib/rootScope';
import PopupPremium from '@components/popups/premium';
import RadioField from '@components/radioField';
import Row, { RadioFormFromRows } from '@components/row';
import SettingSection from '@components/settingSection';
import { AppAddMembersTab } from '@components/solidJsTabs';
import { hideToast, toastNew } from '@components/toast';
import PrivacyType from '@appManagers/utils/privacy/privacyType';
import PrivacySectionController from '@components/privacySectionModel';
const premiumSource = {
    get: () => rootScope.getPremium(),
    subscribe(listener) {
        const onPremium = (premium) => listener(premium);
        rootScope.addEventListener('premium_toggle', onPremium);
        return () => rootScope.removeEventListener('premium_toggle', onPremium);
    }
};
export default class PrivacySection {
    constructor(options) {
        var _a, _b;
        this.options = options;
        this.onTabDestroy = () => this.controller.destroy();
        this.controller = new PrivacySectionController(Object.assign(Object.assign({}, options), { premium: options.premium || premiumSource, managers: {
                getPrivacy: (inputKey) => options.managers.appPrivacyManager.getPrivacy(inputKey),
                setPrivacy: (inputKey, rules) => options.managers.appPrivacyManager.setPrivacy(inputKey, rules),
                getUserInput: (userId) => options.managers.appUsersManager.getUserInput(userId)
            } }));
        this.peerIds = this.controller.peerIds;
        this.extras = this.controller.extras;
        this.radioSection = new SettingSection({ name: options.title, caption: true });
        this.radioRows = new Map;
        const random = randomLong();
        this.controller.radioOptions.forEach(({ type, label }) => {
            const row = new Row({
                radioField: new RadioField({
                    langKey: label,
                    name: random,
                    value: '' + type
                }),
                clickable: (e) => {
                    if (!this.controller.isLocked() || type === PrivacyType.Everybody)
                        return;
                    cancelEvent(e);
                    this.showPremiumError();
                },
                listenerSetter: options.tab.listenerSetter
            });
            this.radioRows.set(type, row);
        });
        const form = RadioFormFromRows([...this.radioRows.values()], (value) => {
            this.controller.setType(+value);
        });
        this.radioSection.content.append(form);
        (_a = options.appendTo) === null || _a === void 0 ? void 0 : _a.append(this.radioSection.container);
        if (!options.noExceptions) {
            const exceptionTexts = options.exceptionTexts || [
                'PrivacySettingsController.NeverAllow',
                'PrivacySettingsController.AlwaysAllow'
            ];
            this.exceptionsSection = new SettingSection({
                name: 'PrivacyExceptions',
                caption: 'PrivacySettingsController.PeerInfo'
            });
            this.exceptions = new Map([
                ['disallow', {
                        titleLangKey: exceptionTexts[0],
                        key: 'disallow',
                        row: null,
                        icon: 'deleteuser',
                        subtitleLangKey: 'PrivacySettingsController.AddUsers',
                        clickable: true
                    }],
                ['allow', {
                        titleLangKey: exceptionTexts[1],
                        key: 'allow',
                        row: null,
                        icon: 'adduser',
                        subtitleLangKey: 'PrivacySettingsController.AddUsers',
                        clickable: true
                    }]
            ]);
            this.exceptions.forEach((exception) => {
                exception.row = new Row(exception);
                attachClickEvent(exception.row.container, () => {
                    void this.openExceptionPicker(exception.key);
                }, { listenerSetter: options.tab.listenerSetter });
                this.exceptionsSection.content.append(exception.row.container);
            });
            (_b = options.appendTo) === null || _b === void 0 ? void 0 : _b.append(this.exceptionsSection.container);
        }
        this.controller.subscribe((snapshot) => this.render(snapshot));
        options.tab.eventListener.addEventListener('destroy', this.onTabDestroy, { once: true });
    }
    isLocked() {
        return this.controller.isLocked();
    }
    get type() {
        return this.controller.type;
    }
    setRadio(type) {
        this.controller.setType(type, true);
    }
    render(snapshot) {
        this.radioRows.forEach((row, type) => {
            row.radioField.locked = snapshot.locked && type !== PrivacyType.Everybody;
            row.radioField.input.checked = snapshot.type === type;
        });
        this.replaceCaption(snapshot.caption);
        if (this.exceptionsSection) {
            this.exceptionsSection.container.classList.toggle('hide', !snapshot.showExceptions);
            this.exceptions.forEach((exception) => {
                const state = snapshot.exceptions[exception.key];
                exception.row.container.classList.toggle('hide', !state.visible);
                exception.row.subtitle.replaceChildren(...this.generateStr(state.summary));
            });
        }
    }
    replaceCaption(caption) {
        const captionElement = this.radioSection.caption;
        if (!caption) {
            captionElement.replaceChildren();
        }
        else if (caption instanceof HTMLElement) {
            captionElement.replaceChildren(caption);
        }
        else {
            _i18n(captionElement, caption);
        }
        captionElement.classList.toggle('hide', !caption);
    }
    openExceptionPicker(key) {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.controller.ready;
            const exception = this.exceptions.get(key);
            const selection = this.controller.getExceptionSelection(key);
            const extras = this.controller.options.allowMiniApps ? [{
                    key: 'miniapps',
                    icon: 'bot_filled',
                    text: 'PrivacyMiniApps',
                    statusLangKey: 'PrivacyMiniAppsStatus'
                }] : undefined;
            this.options.tab.slider.createTab(AppAddMembersTab).open({
                type: 'privacy',
                skippable: true,
                title: exception.titleLangKey,
                placeholder: 'PrivacyModal.Search.Placeholder',
                takeOut: (peerIds, selectedExtras) => {
                    this.controller.setExceptionSelection(key, peerIds, selectedExtras);
                },
                selectedPeerIds: selection.peerIds,
                selectedExtras: selection.extras,
                extraCategories: extras
            });
        });
    }
    showPremiumError() {
        toastNew({
            langPackKey: this.options.premiumError,
            langPackArguments: [anchorCallback(() => {
                    hideToast();
                    PopupPremium.show();
                })]
        });
    }
    generateStr(parts) {
        return join(parts.map(({ key, args }) => i18n(key, args)), false);
    }
}
