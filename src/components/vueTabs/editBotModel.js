var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
export function loadEditBotData(payload, managers) {
    return __awaiter(this, void 0, void 0, function* () {
        const botId = payload.peerId.toUserId();
        const [bioMaxLength, user, botInfo, joinedCommunities] = yield Promise.all([
            Promise.resolve(payload.bioMaxLength),
            managers.appUsersManager.getUser(botId),
            managers.appProfileManager.getBotInfo(botId),
            managers.appCommunitiesManager.getJoinedCommunities().catch(() => [])
        ]);
        return {
            botId,
            peerId: payload.peerId,
            bioMaxLength,
            user: user,
            botInfo,
            joinedCommunities
        };
    });
}
export function isEditBotProfileChanged(draft, data) {
    return draft.firstName !== data.user.first_name ||
        draft.about !== (data.botInfo.about || '');
}
export function isEditBotDirty(draft, data, usernameChanged, hasAvatarPreview) {
    return isEditBotProfileChanged(draft, data) || usernameChanged || hasAvatarPreview;
}
export function createEditBotController(options) {
    let saving = false;
    let disposed = false;
    return {
        isSaving: () => saving,
        save(saveOptions) {
            return __awaiter(this, void 0, void 0, function* () {
                var _a;
                if (disposed || saving || !isEditBotDirty(saveOptions.draft, options.data, saveOptions.usernameChanged, !!saveOptions.uploadAvatar)) {
                    return false;
                }
                saving = true;
                const promises = [
                    options.managers.appProfileManager.setBotInfo(options.data.botId, saveOptions.draft.firstName, saveOptions.draft.about)
                ];
                if (saveOptions.uploadAvatar) {
                    const { file: fileFn, video: videoFn, videoStartTs } = saveOptions.uploadAvatar;
                    promises.push(Promise.all([fileFn(), videoFn === null || videoFn === void 0 ? void 0 : videoFn()]).then(([file, video]) => {
                        return options.managers.appProfileManager.uploadProfilePhoto({
                            file,
                            video,
                            videoStartTs,
                            botId: options.data.botId
                        });
                    }));
                }
                if (saveOptions.usernameChanged) {
                    promises.push(options.managers.appUsersManager.updateUsername(saveOptions.username));
                }
                try {
                    yield Promise.all(promises);
                    if (!disposed)
                        options.close();
                    return true;
                }
                catch (error) {
                    (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, error);
                    return false;
                }
                finally {
                    saving = false;
                }
            });
        },
        dispose() {
            disposed = true;
        }
    };
}
