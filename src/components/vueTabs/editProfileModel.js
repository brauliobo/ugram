var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
export function loadEditProfileData(payload) {
    return __awaiter(this, void 0, void 0, function* () {
        const [bioMaxLength, user, userFull] = yield Promise.all([
            Promise.resolve(payload.bioMaxLength),
            Promise.resolve(payload.user),
            Promise.resolve(payload.userFull)
        ]);
        return { bioMaxLength, user, userFull };
    });
}
export function isEditProfileDirty(draft, data, usernameChanged, personalChannelChanged, hasAvatar) {
    return draft.firstName !== (data.user.first_name || '') ||
        draft.lastName !== (data.user.last_name || '') ||
        draft.bio !== (data.userFull.about || '') ||
        usernameChanged ||
        personalChannelChanged ||
        hasAvatar;
}
export function createEditProfileController(options) {
    let saving = false;
    let disposed = false;
    return {
        isSaving: () => saving,
        save(saveOptions) {
            return __awaiter(this, void 0, void 0, function* () {
                var _a, _b;
                const personalChannelChanged = saveOptions.personalChannelId !== options.initialPersonalChannelId;
                if (disposed || saving || !isEditProfileDirty(saveOptions.draft, options.data, saveOptions.usernameChanged, personalChannelChanged, !!saveOptions.uploadAvatar)) {
                    return false;
                }
                saving = true;
                try {
                    const operations = [options.managers.appProfileManager.updateProfile(saveOptions.draft.firstName, saveOptions.draft.lastName, saveOptions.draft.bio)];
                    if (saveOptions.uploadAvatar) {
                        const { file: fileFn, video: videoFn, videoStartTs } = saveOptions.uploadAvatar;
                        const file = fileFn();
                        const video = videoFn === null || videoFn === void 0 ? void 0 : videoFn();
                        (_a = options.onAvatarUpload) === null || _a === void 0 ? void 0 : _a.call(options, { file, video });
                        operations.push(Promise.all([file, video]).then(([uploadedFile, uploadedVideo]) => {
                            return options.managers.appProfileManager.uploadProfilePhoto({
                                file: uploadedFile,
                                video: uploadedVideo,
                                videoStartTs
                            });
                        }));
                    }
                    if (saveOptions.usernameChanged) {
                        operations.push(options.managers.appUsersManager.updateUsername(saveOptions.username));
                    }
                    if (personalChannelChanged) {
                        operations.push(options.managers.appProfileManager.updatePersonalChannel(saveOptions.personalChannelId || undefined));
                    }
                    yield Promise.all(operations);
                    if (!disposed)
                        options.close();
                    return true;
                }
                catch (error) {
                    (_b = options.onError) === null || _b === void 0 ? void 0 : _b.call(options, error);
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
export function createEditProfileConnectedBotController(initial) {
    let bot;
    let loaded = false;
    let failed = false;
    let disposed = false;
    let requestVersion = 0;
    const listeners = new Set();
    const getSnapshot = () => ({ bot, loaded, failed });
    const emit = () => {
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const controller = {
        getSnapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(getSnapshot());
            return () => listeners.delete(listener);
        },
        load(source) {
            return __awaiter(this, void 0, void 0, function* () {
                const version = ++requestVersion;
                loaded = false;
                failed = false;
                emit();
                try {
                    const nextBot = yield Promise.resolve(source);
                    if (disposed || version !== requestVersion)
                        return false;
                    bot = nextBot;
                    loaded = true;
                    emit();
                    return true;
                }
                catch (_a) {
                    if (!disposed && version === requestVersion) {
                        loaded = false;
                        failed = true;
                        emit();
                    }
                    return false;
                }
            });
        },
        update(nextBot) {
            if (disposed)
                return;
            ++requestVersion;
            bot = nextBot;
            loaded = true;
            failed = false;
            emit();
        },
        dispose() {
            disposed = true;
            listeners.clear();
        }
    };
    void controller.load(initial);
    return controller;
}
