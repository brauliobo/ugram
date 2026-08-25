var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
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
export function saveCurrentCommunityAvatar(options) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const payload = options.getPayload();
        if (!payload) {
            return;
        }
        const [file, video] = yield Promise.all([
            payload.file(),
            (_a = payload.video) === null || _a === void 0 ? void 0 : _a.call(payload)
        ]);
        yield options.save({
            file,
            video,
            videoStartTs: payload.videoStartTs
        });
        if (options.getPayload() === payload) {
            options.clear();
        }
    });
}
export function hasCommunityCreateChanges(current, saved) {
    return !saved ||
        current.title.trim() !== saved.title ||
        current.visibility !== saved.visibility ||
        current.mode !== saved.mode;
}
export function saveCreatedCommunityFields(options) {
    return __awaiter(this, void 0, void 0, function* () {
        const title = options.current.title.trim();
        if (title !== options.saved.title) {
            yield options.saveTitle(title);
            options.saved.title = title;
        }
        if (options.current.visibility !== options.saved.visibility) {
            yield options.saveVisibility(options.current.visibility);
            options.saved.visibility = options.current.visibility;
        }
        if (options.current.mode !== options.saved.mode) {
            yield options.saveMode(options.current.mode);
            options.saved.mode = options.current.mode;
        }
    });
}
