import type {GlobalPrivacySettings} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import PrivacySectionController, {type PrivacySectionManager} from '@components/privacySectionModel';
import type {PrivacyTabBridge} from '@components/vueTabs/privacyTabsModel';
import {createManagerAccess} from '@/vue/adapters';
import {
  applyGiftsSettings,
  applyLastSeenSettings,
  canHideReadTime,
  createGiftsSettingsDraft,
  createLastSeenSettingsDraft,
  giftsSettingsEqual,
  lastSeenSettingsEqual,
  type GiftTypeFlag,
  type GiftsSettingsDraft,
  type LastSeenSettingsDraft
} from '@components/vueTabs/privacyGlobalSettingsModel';

export type PrivacyGlobalManager = PrivacySectionManager & {
  setGlobalPrivacySettings: (settings: GlobalPrivacySettings) => Promise<GlobalPrivacySettings>
};

export type GlobalPrivacyTabBridge = PrivacyTabBridge & {
  onPrivacySaved: (promise: Promise<GlobalPrivacySettings>) => void
};

export function createPrivacyGlobalManager(): PrivacyGlobalManager {
  const managerAccess = createManagerAccess();
  const privacyManager = managerAccess.get('appPrivacyManager');
  const usersManager = managerAccess.get('appUsersManager');

  return {
    getPrivacy: (inputKey) => privacyManager.getPrivacy(inputKey),
    setPrivacy: (inputKey, rules) => privacyManager.setPrivacy(inputKey, rules),
    getUserInput: (userId) => usersManager.getUserInput(userId),
    setGlobalPrivacySettings: (settings) => privacyManager.setGlobalPrivacySettings(settings)
  };
}

type GlobalPrivacyControllerOptions = {
  globalPrivacy: GlobalPrivacySettings,
  managers: PrivacyGlobalManager,
  premium: boolean,
  onPrivacySaved: (promise: Promise<GlobalPrivacySettings>) => void
};

function finishController(
  section: PrivacySectionController<LangPackKey>,
  saveGlobal: () => Promise<GlobalPrivacySettings> | undefined,
  onPrivacySaved: (promise: Promise<GlobalPrivacySettings>) => void
): Promise<void> {
  const sectionPromise = section.destroy();
  const globalPromise = saveGlobal();
  if(globalPromise) onPrivacySaved(globalPromise);
  return Promise.all([sectionPromise, globalPromise]).then(() => {});
}

export class LastSeenPrivacyController {
  public readonly section: PrivacySectionController<LangPackKey>;
  public readonly draft: LastSeenSettingsDraft;

  private readonly globalPrivacy: GlobalPrivacySettings;
  private readonly managers: PrivacyGlobalManager;
  private readonly onPrivacySaved: (promise: Promise<GlobalPrivacySettings>) => void;
  private destroyPromise?: Promise<void>;

  constructor(options: GlobalPrivacyControllerOptions) {
    this.globalPrivacy = options.globalPrivacy;
    this.draft = createLastSeenSettingsDraft(options.globalPrivacy);
    this.managers = options.managers;
    this.onPrivacySaved = options.onPrivacySaved;
    this.section = new PrivacySectionController<LangPackKey>({
      title: 'LastSeenTitle',
      inputKey: 'inputPrivacyKeyStatusTimestamp',
      captions: [
        'PrivacySettingsController.LastSeenDescription',
        'PrivacySettingsController.LastSeenDescription',
        'PrivacySettingsController.LastSeenDescription'
      ],
      exceptionTexts: [
        'PrivacySettingsController.NeverShare',
        'PrivacySettingsController.AlwaysShare'
      ],
      managers: options.managers
    });
  }

  public canHideReadTime() {
    return canHideReadTime(this.section.type, this.section.peerIds.disallow);
  }

  public destroy() {
    if(this.destroyPromise) return this.destroyPromise;

    this.destroyPromise = finishController(
      this.section,
      (): Promise<GlobalPrivacySettings> | undefined => {
        const hideReadTime = this.canHideReadTime();
        if(lastSeenSettingsEqual(this.globalPrivacy, this.draft, hideReadTime)) return;
        return this.managers.setGlobalPrivacySettings(
          applyLastSeenSettings(this.globalPrivacy, this.draft, hideReadTime)
        );
      },
      this.onPrivacySaved
    );
    return this.destroyPromise;
  }
}

export class GiftsPrivacyController {
  public readonly section: PrivacySectionController<LangPackKey>;
  public readonly draft: GiftsSettingsDraft;

  private readonly globalPrivacy: GlobalPrivacySettings;
  private readonly managers: PrivacyGlobalManager;
  private readonly onPrivacySaved: (promise: Promise<GlobalPrivacySettings>) => void;
  private isPremium: boolean;
  private destroyPromise?: Promise<void>;

  constructor(options: GlobalPrivacyControllerOptions) {
    this.globalPrivacy = options.globalPrivacy;
    this.draft = createGiftsSettingsDraft(options.globalPrivacy);
    this.managers = options.managers;
    this.onPrivacySaved = options.onPrivacySaved;
    this.isPremium = options.premium;
    this.section = new PrivacySectionController<LangPackKey>({
      title: 'Privacy.Gifts',
      inputKey: 'inputPrivacyKeyStarGiftsAutoSave',
      captions: ['Privacy.GiftsCaption', 'Privacy.GiftsCaption', 'Privacy.GiftsCaption'],
      exceptionTexts: [
        'PrivacySettingsController.NeverAllow',
        'PrivacySettingsController.AlwaysAllow'
      ],
      allowMiniApps: true,
      managers: options.managers
    });
  }

  public setPremium(value: boolean) {
    this.isPremium = value;
  }

  public setGiftType(flag: GiftTypeFlag, allowed: boolean) {
    if(!this.isPremium) return false;
    this.draft.giftTypes[flag] = allowed;
    return true;
  }

  public setShowGiftsButton(value: boolean) {
    if(!this.isPremium) return false;
    this.draft.showGiftsButton = value;
    return true;
  }

  public destroy() {
    if(this.destroyPromise) return this.destroyPromise;

    this.destroyPromise = finishController(
      this.section,
      (): Promise<GlobalPrivacySettings> | undefined => {
        if(!this.isPremium || giftsSettingsEqual(this.globalPrivacy, this.draft)) return;
        return this.managers.setGlobalPrivacySettings(
          applyGiftsSettings(this.globalPrivacy, this.draft)
        );
      },
      this.onPrivacySaved
    );
    return this.destroyPromise;
  }
}
