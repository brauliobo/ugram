var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import rootScope from '@lib/rootScope';
import PopupPeer from '@components/popups/peer';
import LimitLine from '@components/limit';
import PopupPremium from '@components/popups/premium';
const a = {
    pin: {
        title: 'LimitReached',
        description: 'LimitReachedPinDialogs',
        descriptionPremium: 'LimitReachedPinDialogsPremium',
        descriptionLocked: 'LimitReachedPinDialogsLocked',
        icon: 'limit_pin'
    },
    folders: {
        title: 'LimitReached',
        description: 'LimitReachedFolders',
        descriptionPremium: 'LimitReachedFoldersPremium',
        descriptionLocked: 'LimitReachedFoldersLocked',
        icon: 'limit_folders'
    },
    folderPeers: {
        title: 'LimitReached',
        description: 'LimitReachedChatInFolders',
        descriptionPremium: 'LimitReachedChatInFoldersPremium',
        descriptionLocked: 'LimitReachedChatInFoldersLocked',
        icon: 'limit_folders'
    },
    chatlistInvites: {
        title: 'LimitReached',
        description: 'LimitReachedSharedFolderInvites',
        descriptionPremium: 'LimitReachedSharedFolderInvitesPremium',
        descriptionLocked: 'LimitReachedSharedFolderInvitesLocked',
        icon: 'limit_link'
    },
    savedPin: {
        title: 'LimitReached',
        description: 'LimitReachedPinDialogs',
        descriptionPremium: 'LimitReachedPinDialogsPremium',
        descriptionLocked: 'LimitReachedPinDialogsLocked',
        icon: 'limit_pin'
    },
    channels: {
        title: 'LimitReached',
        description: 'LimitReachedCommunities',
        descriptionPremium: 'LimitReachedCommunitiesPremium',
        descriptionLocked: 'LimitReachedCommunitiesLocked',
        icon: 'limit_chat'
    }
};
class P extends PopupPeer {
    constructor(options) {
        super('popup-limit', {
            buttons: options.isPremium === undefined ? [{
                    langKey: 'LimitReached.Ok',
                    isCancel: true
                }] : (options.isPremium ? [{
                    langKey: 'OK',
                    isCancel: true
                }] : [{
                    langKey: 'IncreaseLimit',
                    callback: () => {
                        PopupPremium.show({ feature: options.feature });
                    },
                    iconRight: 'premium_double'
                }, {
                    langKey: 'Cancel',
                    isCancel: true
                }]),
            descriptionLangKey: options.isPremium === undefined ? options.strings.descriptionLocked : (options.isPremium ? options.strings.descriptionPremium : options.strings.description),
            descriptionLangArgs: options.isPremium ? [options.limitPremium] : [options.limit, options.limitPremium],
            titleLangKey: options.strings.title,
            body: !!options.popupRef
        });
        const limit = new LimitLine({
            limitPremium: options.limitPremium,
            hint: {
                icon: options.strings.icon,
                content: '' + (options.isPremium ? options.limitPremium : options.limit)
            }
        });
        if (options.isPremium !== undefined) {
            limit.setProgress(options.isPremium ? 1 : 0.5);
        }
        else {
            const limitLine = limit.container.querySelector('.limit-line');
            limitLine === null || limitLine === void 0 ? void 0 : limitLine.remove();
        }
        this.description.before(limit.container);
        // if(options.isPremium === false) {
        //   this.buttons.pop().element.remove();
        // }
        limit._setHintActive();
    }
}
export default function showLimitPopup(type, popupRef) {
    return __awaiter(this, void 0, void 0, function* () {
        // const featureMap: {[type in keyof typeof a]?: PremiumPromoFeatureType} = {
        //   folders: 'double_limits',
        //   pin: 'double_limits',
        //   chatlistInvites: 'double_limits'
        // };
        const feature = 'double_limits';
        const [appConfig, limit, limitPremium] = yield Promise.all([
            rootScope.managers.apiManager.getAppConfig(),
            ...[false, true].map((v) => rootScope.managers.apiManager.getLimit(type, v))
        ]);
        const isLocked = appConfig.premium_purchase_blocked;
        const popup = new P({
            isPremium: isLocked ? undefined : rootScope.premium,
            limit,
            limitPremium,
            // feature: featureMap[type]
            feature,
            popupRef,
            strings: a[type]
        });
        if (popupRef) {
            popupRef(popup);
        }
        else {
            popup.show();
        }
    });
}
