export function isForumTopic(dialog) {
    return (dialog === null || dialog === void 0 ? void 0 : dialog._) === 'forumTopic';
}
export function isSavedDialog(dialog) {
    return (dialog === null || dialog === void 0 ? void 0 : dialog._) === 'savedDialog';
}
export function isMonoforumDialog(dialog) {
    return (dialog === null || dialog === void 0 ? void 0 : dialog._) === 'monoForumDialog';
}
export function isDialog(dialog) {
    return (dialog === null || dialog === void 0 ? void 0 : dialog._) === 'dialog';
}
