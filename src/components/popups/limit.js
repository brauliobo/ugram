
import PopupPeer from '@components/popups/peer';
import LimitLine from '@components/limit';
import PopupPremium from '@components/popups/premium';
import '@components/popups/limit.scss';
import backend from '@backend';
const LIMIT_KEY_MAP = {
    pin: 'pinnedDialogs',
    folders: 'folders',
    folderPeers: 'chatsPerFolder',
    chatlistInvites: 'folderInviteLinks',
    savedPin: 'pinnedSavedDialogs',
    channels: 'joinedChannels'
};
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
export default async function showLimitPopup(type, popupRef) {
    
        // const featureMap: {[type in keyof typeof a]?: PremiumPromoFeatureType} = {
        //   folders: 'double_limits',
        //   pin: 'double_limits',
        //   chatlistInvites: 'double_limits'
        // };
        const feature = 'double_limits';
        const limitKey = LIMIT_KEY_MAP[type];
        const [availability, defaultLimits, premiumLimits] = await Promise.all([
            backend.session.getAvailability(),
            backend.session.getLimits({premium: false}),
            backend.session.getLimits({premium: true})
        ]);
        const limit = defaultLimits?.[limitKey];
        const limitPremium = premiumLimits?.[limitKey];
        const isLocked = !availability.premiumPurchase;
        const popup = new P({
            isPremium: isLocked ? undefined : backend.session.peekPremium(),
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
    
}
