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
export function createEditProfileUsernameController(options) {
    let value = options.original || '';
    let status = 'neutral';
    let errorType;
    let disposed = false;
    let timer;
    let requestVersion = 0;
    const listeners = new Set();
    const getSnapshot = () => ({
        value,
        status,
        errorType,
        changed: value !== options.original && (value === '' || status === 'available'),
        purchaseUsername: errorType === 'USERNAME_PURCHASE_AVAILABLE' ? value : undefined
    });
    const emit = () => {
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const clearPending = () => {
        clearTimeout(timer);
        timer = undefined;
        ++requestVersion;
    };
    const check = (username) => __awaiter(this, void 0, void 0, function* () {
        const version = ++requestVersion;
        try {
            const available = yield options.checkUsername(username);
            if(disposed || version !== requestVersion || value !== username)
                return;
            status = available ? 'available' : 'taken';
            errorType = available ? undefined : 'USERNAME_TAKEN';
        }
        catch(error) {
            if(disposed || version !== requestVersion || value !== username)
                return;
            errorType = error === null || error === void 0 ? void 0 : error.type;
            status = errorType === 'USERNAME_PURCHASE_AVAILABLE' || errorType === 'USERNAME_TAKEN' ? 'taken' : 'invalid';
        }
        emit();
    });
    return {
        getSnapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(getSnapshot());
            return () => listeners.delete(listener);
        },
        setValue(nextValue) {
            if(disposed)
                return;
            clearPending();
            value = nextValue.trim();
            errorType = undefined;
            if(value === options.original || value === '') {
                status = 'neutral';
            }
            else if(!options.isValid(value)) {
                status = 'invalid';
            }
            else {
                status = 'checking';
                timer = setTimeout(() => {
                    timer = undefined;
                    void check(value);
                }, options.delay === undefined ? 150 : options.delay);
            }
            emit();
        },
        checkNow() {
            if(status !== 'checking')
                return Promise.resolve();
            clearTimeout(timer);
            timer = undefined;
            return check(value);
        },
        dispose() {
            disposed = true;
            clearPending();
            listeners.clear();
        }
    };
}
export function createEditProfileUsernamesController(options) {
    let usernames = (options.usernames || []).map((username) => ({
        username: username.username,
        pFlags: Object.assign({}, username.pFlags)
    }));
    let busyUsername;
    let disposed = false;
    const listeners = new Set();
    const getSnapshot = () => ({usernames, busyUsername});
    const emit = () => {
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const activeOrder = () => usernames.filter((username) => username.pFlags.active).map((username) => username.username);
    return {
        getSnapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(getSnapshot());
            return () => listeners.delete(listener);
        },
        replace(nextUsernames) {
            if(disposed)
                return;
            usernames = (nextUsernames || []).map((username) => ({username: username.username, pFlags: Object.assign({}, username.pFlags)}));
            emit();
        },
        toggle(username) {
            return __awaiter(this, void 0, void 0, function* () {
                const item = usernames.find((candidate) => candidate.username === username);
                if(disposed || busyUsername || !item || item.pFlags.editable)
                    return false;
                busyUsername = username;
                emit();
                const active = !item.pFlags.active;
                try {
                    yield options.toggleUsername({username, active});
                    if(!disposed)
                        item.pFlags.active = active || undefined;
                    return true;
                }
                catch(error) {
                    options.onError === null || options.onError === void 0 ? void 0 : options.onError(error);
                    return false;
                }
                finally {
                    if(!disposed) {
                        busyUsername = undefined;
                        emit();
                    }
                }
            });
        },
        reorder(username, offset) {
            return __awaiter(this, void 0, void 0, function* () {
                if(disposed || busyUsername || !offset)
                    return false;
                const active = usernames.filter((item) => item.pFlags.active);
                const index = active.findIndex((item) => item.username === username);
                const nextIndex = index + offset;
                if(index < 0 || nextIndex < 0 || nextIndex >= active.length)
                    return false;
                const previous = usernames.slice();
                const activeSlots = usernames.reduce((slots, item, itemIndex) => {
                    if(item.pFlags.active)
                        slots.push(itemIndex);
                    return slots;
                }, []);
                const moving = active.splice(index, 1)[0];
                active.splice(nextIndex, 0, moving);
                usernames = usernames.slice();
                activeSlots.forEach((slot, itemIndex) => usernames[slot] = active[itemIndex]);
                busyUsername = username;
                emit();
                try {
                    yield options.reorderUsernames(activeOrder());
                    return true;
                }
                catch(error) {
                    usernames = previous;
                    options.onError === null || options.onError === void 0 ? void 0 : options.onError(error);
                    return false;
                }
                finally {
                    if(!disposed) {
                        busyUsername = undefined;
                        emit();
                    }
                }
            });
        },
        dispose() {
            disposed = true;
            listeners.clear();
        }
    };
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
