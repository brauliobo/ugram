export function shouldOpenForumTopicSelector(options) {
    return !!options.useTopics && (options.isForum ||
        options.isBotforum ||
        options.isMonoforum);
}
export function updateForwardSelection(selected, item, adding) {
    const next = selected.filter((selectedItem) => {
        if (selectedItem.key === item.key) {
            return false;
        }
        if (!adding && selectedItem.peerId === item.peerId) {
            return false;
        }
        if (adding && item.threadId !== undefined && selectedItem.peerId === item.peerId) {
            return false;
        }
        return true;
    });
    if (adding) {
        next.push(item);
    }
    return next;
}
export function getForwardSelectionPeerIds(selected) {
    return [...new Set(selected.map(({ peerId }) => peerId))];
}
export function getForwardForumParentPeerIds(keys) {
    return [...new Set(keys.map((key) => Number(('' + key).split('_')[0])))];
}
export function getForwardFooterMode(options) {
    if (options.canCopyLink && !options.hasSelection && !options.hasMessage) {
        return 'copy-link';
    }
    if (options.hasSelection || options.hasMessage) {
        return 'send';
    }
    return 'hidden';
}
