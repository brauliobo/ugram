import anchorCallback from '@helpers/dom/anchorCallback';
import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import {randomLong} from '@helpers/random';
import {AppManagers} from '@lib/managers';
import {i18n, join, LangPackKey, _i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import PopupPremium from '@components/popups/premium';
import RadioField from '@components/radioField';
import Row, {RadioFormFromRows} from '@components/row';
import Scrollable from '@components/scrollable';
import SettingSection from '@components/settingSection';
import {AppAddMembersTab} from '@components/solidJsTabs';
import {SliderSuperTabEventable} from '@components/sliderTab';
import {hideToast, toastNew} from '@components/toast';
import PrivacyType from '@appManagers/utils/privacy/privacyType';
import PrivacySectionController, {
  PrivacyExceptionKey,
  PrivacySectionControllerOptions,
  PrivacySectionSnapshot,
  PrivacySummaryPart
} from '@components/privacySectionModel';

export type PrivacySectionStr = LangPackKey | '' | HTMLElement;

type PrivacySectionOptions = Omit<PrivacySectionControllerOptions<PrivacySectionStr>, 'managers'> & {
  tab: SliderSuperTabEventable,
  appendTo?: Scrollable,
  managers: AppManagers
};

type PrivacyException = {
  titleLangKey: LangPackKey,
  key: PrivacyExceptionKey,
  row: Row,
  icon: Icon,
  subtitleLangKey: LangPackKey,
  clickable: true
};

const premiumSource = {
  get: () => rootScope.getPremium(),
  subscribe(listener: (premium: boolean) => void) {
    const onPremium = (premium: boolean) => listener(premium);
    rootScope.addEventListener('premium_toggle', onPremium);
    return () => rootScope.removeEventListener('premium_toggle', onPremium);
  }
};

export default class PrivacySection {
  public radioRows: Map<PrivacyType, Row>;
  public radioSection: SettingSection;
  public exceptionsSection: SettingSection;
  public exceptions: Map<PrivacyExceptionKey, PrivacyException>;
  public peerIds: Record<PrivacyExceptionKey, PeerId[]>;
  public extras: Record<PrivacyExceptionKey, Set<string>>;

  private readonly controller: PrivacySectionController<PrivacySectionStr>;

  constructor(public options: PrivacySectionOptions) {
    this.controller = new PrivacySectionController({
      ...options,
      premium: options.premium || premiumSource,
      managers: {
        getPrivacy: (inputKey) => options.managers.appPrivacyManager.getPrivacy(inputKey),
        setPrivacy: (inputKey, rules) => options.managers.appPrivacyManager.setPrivacy(inputKey, rules),
        getUserInput: (userId) => options.managers.appUsersManager.getUserInput(userId)
      }
    });
    this.peerIds = this.controller.peerIds;
    this.extras = this.controller.extras;

    this.radioSection = new SettingSection({name: options.title, caption: true});
    this.radioRows = new Map;

    const random = randomLong();
    this.controller.radioOptions.forEach(({type, label}) => {
      const row = new Row({
        radioField: new RadioField({
          langKey: label,
          name: random,
          value: '' + type
        }),
        clickable: (e) => {
          if(!this.controller.isLocked() || type === PrivacyType.Everybody) return;
          cancelEvent(e);
          this.showPremiumError();
        },
        listenerSetter: options.tab.listenerSetter
      });
      this.radioRows.set(type, row);
    });

    const form = RadioFormFromRows([...this.radioRows.values()], (value) => {
      this.controller.setType(+value as PrivacyType);
    });
    this.radioSection.content.append(form);
    options.appendTo?.append(this.radioSection.container);

    if(!options.noExceptions) {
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
      ] as [PrivacyExceptionKey, PrivacyException][]);

      this.exceptions.forEach((exception) => {
        exception.row = new Row(exception);
        attachClickEvent(exception.row.container, () => {
          void this.openExceptionPicker(exception.key);
        }, {listenerSetter: options.tab.listenerSetter});
        this.exceptionsSection.content.append(exception.row.container);
      });

      options.appendTo?.append(this.exceptionsSection.container);
    }

    this.controller.subscribe((snapshot) => this.render(snapshot));
    options.tab.eventListener.addEventListener('destroy', this.onTabDestroy, {once: true});
  }

  public isLocked() {
    return this.controller.isLocked();
  }

  public get type() {
    return this.controller.type;
  }

  public onTabDestroy = () => this.controller.destroy();

  public setRadio(type: PrivacyType) {
    this.controller.setType(type, true);
  }

  private render(snapshot: PrivacySectionSnapshot<PrivacySectionStr>) {
    this.radioRows.forEach((row, type) => {
      row.radioField.locked = snapshot.locked && type !== PrivacyType.Everybody;
      row.radioField.input.checked = snapshot.type === type;
    });

    this.replaceCaption(snapshot.caption);

    if(this.exceptionsSection) {
      this.exceptionsSection.container.classList.toggle('hide', !snapshot.showExceptions);
      this.exceptions.forEach((exception) => {
        const state = snapshot.exceptions[exception.key];
        exception.row.container.classList.toggle('hide', !state.visible);
        exception.row.subtitle.replaceChildren(...this.generateStr(state.summary));
      });
    }
  }

  private replaceCaption(caption?: PrivacySectionStr) {
    const captionElement = this.radioSection.caption;
    if(!caption) {
      captionElement.replaceChildren();
    } else if(caption instanceof HTMLElement) {
      captionElement.replaceChildren(caption);
    } else {
      _i18n(captionElement, caption);
    }
    captionElement.classList.toggle('hide', !caption);
  }

  private async openExceptionPicker(key: PrivacyExceptionKey) {
    await this.controller.ready;
    const exception = this.exceptions.get(key);
    const selection = this.controller.getExceptionSelection(key);
    const extras = this.controller.options.allowMiniApps ? [{
      key: 'miniapps',
      icon: 'bot_filled' as Icon,
      text: 'PrivacyMiniApps' as LangPackKey,
      statusLangKey: 'PrivacyMiniAppsStatus' as LangPackKey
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
  }

  private showPremiumError() {
    toastNew({
      langPackKey: this.options.premiumError,
      langPackArguments: [anchorCallback(() => {
        hideToast();
        PopupPremium.show();
      })]
    });
  }

  private generateStr(parts: PrivacySummaryPart[]) {
    return join(parts.map(({key, args}) => i18n(key, args)), false);
  }
}
