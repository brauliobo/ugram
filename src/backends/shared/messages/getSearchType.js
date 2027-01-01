export default function getSearchType(options) {
    const isSearch = !!(options.inputFilter || options.savedReaction || options.query || options.isPublicHashtag);
    if (!isSearch) {
        return;
    }
    if (options.isCacheableSearch) {
        return 'cached';
    }
    return options.query || !options.peerId || options.fromPeerId ? 'uncached' : 'cached';
}
