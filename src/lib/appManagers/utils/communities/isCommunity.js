export default function isCommunity(chat) {
    return (chat === null || chat === void 0 ? void 0 : chat._) === 'community' || (chat === null || chat === void 0 ? void 0 : chat._) === 'communityForbidden';
}
