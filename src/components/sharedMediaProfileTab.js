const PROFILE_TAB_BY_MEDIA_TYPE = {
    stories: { _: 'profileTabPosts' },
    gifts: { _: 'profileTabGifts' },
    media: { _: 'profileTabMedia' },
    files: { _: 'profileTabFiles' },
    music: { _: 'profileTabMusic' },
    voice: { _: 'profileTabVoice' },
    links: { _: 'profileTabLinks' },
    gifs: { _: 'profileTabGifs' }
};
const MEDIA_TYPE_BY_PROFILE_TAB = {
    profileTabPosts: 'stories',
    profileTabGifts: 'gifts',
    profileTabMedia: 'media',
    profileTabFiles: 'files',
    profileTabMusic: 'music',
    profileTabVoice: 'voice',
    profileTabLinks: 'links',
    profileTabGifs: 'gifs'
};
export function getProfileTabForMediaType(type) {
    return PROFILE_TAB_BY_MEDIA_TYPE[type];
}
export function getMediaTypeForProfileTab(tab) {
    return tab ? MEDIA_TYPE_BY_PROFILE_TAB[tab._] : undefined;
}
export function canSetMainProfileTabForMediaType(type, options) {
    if (!getProfileTabForMediaType(type)) {
        return false;
    }
    return options.isEditableBroadcast ||
        options.isSavedMessages ||
        (options.isSelf && (type === 'stories' || type === 'gifts'));
}
export function orderMediaTabsByMain(tabs, mainType, isVisible = () => true) {
    const ordered = [...tabs];
    const mainIndex = ordered.findIndex((tab) => tab.type === mainType && isVisible(tab));
    if (mainIndex <= 0) {
        return ordered;
    }
    const [mainTab] = ordered.splice(mainIndex, 1);
    ordered.unshift(mainTab);
    return ordered;
}
