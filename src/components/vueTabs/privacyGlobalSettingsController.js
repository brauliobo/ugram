import PrivacySectionController from '@components/privacySectionModel';

import { applyGiftsSettings, applyLastSeenSettings, canHideReadTime, createGiftsSettingsDraft, createLastSeenSettingsDraft, giftsSettingsEqual, lastSeenSettingsEqual } from '@components/vueTabs/privacyGlobalSettingsModel';
import backend from '@backend';
import {PrivacyKeyKind} from '@backend/model';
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
        this.onPrivacySaved = options.onPrivacySaved;
        this.section = new PrivacySectionController({
            title: 'LastSeenTitle',
            inputKey: PrivacyKeyKind.STATUS_TIMESTAMP,
            captions: [
                'PrivacySettingsController.LastSeenDescription',
                'PrivacySettingsController.LastSeenDescription',
                'PrivacySettingsController.LastSeenDescription'
            ],
            exceptionTexts: [
                'PrivacySettingsController.NeverShare',
                'PrivacySettingsController.AlwaysShare'
            ]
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
            return backend.privacy.setGlobalSettings(applyLastSeenSettings(this.globalPrivacy, this.draft, hideReadTime));
        }, this.onPrivacySaved);
        return this.destroyPromise;
    }
}
export class GiftsPrivacyController {
    constructor(options) {
        this.globalPrivacy = options.globalPrivacy;
        this.draft = createGiftsSettingsDraft(options.globalPrivacy);
        this.onPrivacySaved = options.onPrivacySaved;
        this.isPremium = options.premium;
        this.section = new PrivacySectionController({
            title: 'Privacy.Gifts',
            inputKey: PrivacyKeyKind.STAR_GIFTS_AUTO_SAVE,
            captions: ['Privacy.GiftsCaption', 'Privacy.GiftsCaption', 'Privacy.GiftsCaption'],
            exceptionTexts: [
                'PrivacySettingsController.NeverAllow',
                'PrivacySettingsController.AlwaysAllow'
            ],
            allowMiniApps: true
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
            return backend.privacy.setGlobalSettings(applyGiftsSettings(this.globalPrivacy, this.draft));
        }, this.onPrivacySaved);
        return this.destroyPromise;
    }
}
