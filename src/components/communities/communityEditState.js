export const COMMUNITY_TITLE_MAX_LENGTH = 128;
export const COMMUNITY_DESCRIPTION_MAX_LENGTH = 255;
export function hasCommunityEditChanges(options) {
    return (options.canEditInfo &&
        (options.title.trim() !== options.savedTitle ||
            (options.about || '') !== (options.savedAbout || '') ||
            options.hasAvatarPreview)) || (options.canManageChats &&
        options.mode !== options.savedMode);
}
export function canSaveCommunityEdit(options) {
    return hasCommunityEditChanges(options) &&
        (!options.canEditInfo || !!options.title.trim()) &&
        (!options.canEditInfo || [...(options.about || '')].length <= COMMUNITY_DESCRIPTION_MAX_LENGTH) &&
        !options.saving;
}
export async function saveCurrentCommunityAvatar(options) {
    var _a;
    const payload = options.getPayload();
    if (!payload) {
        return;
    }
    const [file, video] = await Promise.all([
        payload.file(),
        (_a = payload.video) === null || _a === void 0 ? void 0 : _a.call(payload)
    ]);
    await options.save({
        file,
        video,
        videoStartTs: payload.videoStartTs
    });
    if (options.getPayload() === payload) {
        options.clear();
    }
}
export function hasCommunityCreateChanges(current, saved) {
    return !saved ||
        current.title.trim() !== saved.title ||
        current.visibility !== saved.visibility ||
        current.mode !== saved.mode;
}
export async function saveCreatedCommunityFields(options) {
    const title = options.current.title.trim();
    if (title !== options.saved.title) {
        await options.saveTitle(title);
        options.saved.title = title;
    }
    if (options.current.visibility !== options.saved.visibility) {
        await options.saveVisibility(options.current.visibility);
        options.saved.visibility = options.current.visibility;
    }
    if (options.current.mode !== options.saved.mode) {
        await options.saveMode(options.current.mode);
        options.saved.mode = options.current.mode;
    }
}
