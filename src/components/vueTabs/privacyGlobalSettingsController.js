import PrivacySectionController from '@components/privacySectionModel';
import { createManagerAccess } from '@/vue/adapters';
import { applyGiftsSettings, applyLastSeenSettings, canHideReadTime, createGiftsSettingsDraft, createLastSeenSettingsDraft, giftsSettingsEqual, lastSeenSettingsEqual } from '@components/vueTabs/privacyGlobalSettingsModel';
export function createPrivacyGlobalManager() {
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
function finishController(section, saveGlobal, onPrivacySaved) {
    const sectionPromise = section.destroy();
    const globalPromise = saveGlobal();
    if (globalPromise)
        onPrivacySaved(globalPromise);
    return Promise.all([sectionPromise, globalPromise]).then(() => { });
}
export class LastSeenPrivacyController {
    constructor(options) {
        this.globalPrivacy = options.globalPrivacy;
        this.draft = createLastSeenSettingsDraft(options.globalPrivacy);
        this.managers = options.managers;
        this.onPrivacySaved = options.onPrivacySaved;
        this.section = new PrivacySectionController({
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
    canHideReadTime() {
        return canHideReadTime(this.section.type, this.section.peerIds.disallow);
    }
    destroy() {
        if (this.destroyPromise)
            return this.destroyPromise;
        this.destroyPromise = finishController(this.section, () => {
            const hideReadTime = this.canHideReadTime();
            if (lastSeenSettingsEqual(this.globalPrivacy, this.draft, hideReadTime))
                return;
            return this.managers.setGlobalPrivacySettings(applyLastSeenSettings(this.globalPrivacy, this.draft, hideReadTime));
        }, this.onPrivacySaved);
        return this.destroyPromise;
    }
}
export class GiftsPrivacyController {
    constructor(options) {
        this.globalPrivacy = options.globalPrivacy;
        this.draft = createGiftsSettingsDraft(options.globalPrivacy);
        this.managers = options.managers;
        this.onPrivacySaved = options.onPrivacySaved;
        this.isPremium = options.premium;
        this.section = new PrivacySectionController({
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
    setPremium(value) {
        this.isPremium = value;
    }
    setGiftType(flag, allowed) {
        if (!this.isPremium)
            return false;
        this.draft.giftTypes[flag] = allowed;
        return true;
    }
    setShowGiftsButton(value) {
        if (!this.isPremium)
            return false;
        this.draft.showGiftsButton = value;
        return true;
    }
    destroy() {
        if (this.destroyPromise)
            return this.destroyPromise;
        this.destroyPromise = finishController(this.section, () => {
            if (!this.isPremium || giftsSettingsEqual(this.globalPrivacy, this.draft))
                return;
            return this.managers.setGlobalPrivacySettings(applyGiftsSettings(this.globalPrivacy, this.draft));
        }, this.onPrivacySaved);
        return this.destroyPromise;
    }
}
