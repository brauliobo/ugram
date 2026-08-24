export function getFolderItemState(item, selectedFolderId) {
    var _a, _b;
    const selected = item.id === selectedFolderId;
    const hasNotifications = !!((_a = item.notifications) === null || _a === void 0 ? void 0 : _a.count);
    return {
        selected,
        hasNotifications,
        badgeColor: ((_b = item.notifications) === null || _b === void 0 ? void 0 : _b.muted) ? 'gray' : 'primary',
        iconColor: selected ? 'primary-color' : 'folders-sidebar-item-color'
    };
}
