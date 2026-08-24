export const USE_COMMUNITY_NAVIGATION_TAB = true;
export default function shouldOpenForumAsNavigationTab(options) {
    var _a;
    return options.hasNavigationHistory || (options.isCommunity &&
        (((_a = options.useCommunityNavigationTab) !== null && _a !== void 0 ? _a : USE_COMMUNITY_NAVIGATION_TAB) ||
            options.isNarrowScreen));
}
