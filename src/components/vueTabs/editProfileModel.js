import {BackendErrorKind} from '@backend/model';
import backend from '@backend';
export async function loadEditProfileData(payload) {
        const [bioMaxLength, user, userFull] = await Promise.all([
            Promise.resolve(payload.bioMaxLength),
            Promise.resolve(payload.user),
            Promise.resolve(payload.userFull)
        ]);
        return { bioMaxLength, user, userFull };
    }
export function isEditProfileDirty(draft, data, usernameChanged, personalChannelChanged, hasAvatar) {
    return draft.firstName !== backend.model.peer.firstName(data.user) ||
        draft.lastName !== backend.model.peer.lastName(data.user) ||
        draft.bio !== (data.userFull.about || '') ||
        usernameChanged ||
        personalChannelChanged ||
        hasAvatar;
}
export function createEditProfileUsernameController(options) {
    let value = options.original || '';
    let status = 'neutral';
    let errorKind;
    let disposed = false;
    let timer;
    let requestVersion = 0;
    const listeners = new Set();
    const getSnapshot = () => ({
        value,
        status,
        errorKind,
        changed: value !== options.original && (value === '' || status === 'available'),
        purchaseUsername: errorKind === BackendErrorKind.HANDLE_FOR_SALE ? value : undefined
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
    const check = async(username) => {
        const version = ++requestVersion;
        try {
            const available = await options.checkUsername(username);
            if(disposed || version !== requestVersion || value !== username)
                return;
            status = available ? 'available' : 'taken';
            errorKind = available ? undefined : BackendErrorKind.HANDLE_TAKEN;
        }
        catch(error) {
            if(disposed || version !== requestVersion || value !== username)
                return;
            errorKind = backend.model.error.kind(error);
            status = errorKind === BackendErrorKind.HANDLE_FOR_SALE || errorKind === BackendErrorKind.HANDLE_TAKEN ? 'taken' : 'invalid';
        }
        emit();
    };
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
            errorKind = undefined;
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
function normalizeProfileUsername(username) {
    return {
        username: username.username,
        active: backend.model.peer.isUsernameActive(username),
        editable: backend.model.peer.isUsernameEditable(username)
    };
}
export function createEditProfileUsernamesController(options) {
    let usernames = (options.usernames || []).map(normalizeProfileUsername);
    let busyUsername;
    let disposed = false;
    const listeners = new Set();
    const getSnapshot = () => ({usernames, busyUsername});
    const emit = () => {
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const activeOrder = () => usernames.filter((username) => username.active).map((username) => username.username);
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
            usernames = (nextUsernames || []).map(normalizeProfileUsername);
            emit();
        },
        async toggle(username) {
                const item = usernames.find((candidate) => candidate.username === username);
                if(disposed || busyUsername || !item || item.editable)
                    return false;
                busyUsername = username;
                emit();
                const active = !item.active;
                try {
                    await options.toggleUsername({username, active});
                    if(!disposed) {
                        usernames = usernames.map((candidate) => candidate.username === username ? {
                            ...candidate,
                            active
                        } : candidate);
                    }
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
            },
        async reorder(username, offset) {
                if(disposed || busyUsername || !offset)
                    return false;
                const active = usernames.filter((item) => item.active);
                const index = active.findIndex((item) => item.username === username);
                const nextIndex = index + offset;
                if(index < 0 || nextIndex < 0 || nextIndex >= active.length)
                    return false;
                const previous = usernames.slice();
                const activeSlots = usernames.reduce((slots, item, itemIndex) => {
                    if(item.active)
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
                    await options.reorderUsernames(activeOrder());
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
        async save(saveOptions) {
                var _a, _b;
                const personalChannelChanged = saveOptions.personalChannelId !== options.initialPersonalChannelId;
                if (disposed || saving || !isEditProfileDirty(saveOptions.draft, options.data, saveOptions.usernameChanged, personalChannelChanged, !!saveOptions.uploadAvatar)) {
                    return false;
                }
                saving = true;
                try {
                    const operations = [backend.profile.updateOwn({firstName: saveOptions.draft.firstName, lastName: saveOptions.draft.lastName, bio: saveOptions.draft.bio})];
                    if (saveOptions.uploadAvatar) {
                        const { file: fileFn, video: videoFn, videoStartTs } = saveOptions.uploadAvatar;
                        const file = fileFn();
                        const video = videoFn === null || videoFn === void 0 ? void 0 : videoFn();
                        (_a = options.onAvatarUpload) === null || _a === void 0 ? void 0 : _a.call(options, { file, video });
                        operations.push(Promise.all([file, video]).then(([uploadedFile, uploadedVideo]) => {
                            return backend.profile.uploadPhoto({
                                file: uploadedFile,
                                video: uploadedVideo,
                                videoStartTs
                            });
                        }));
                    }
                    if (saveOptions.usernameChanged) {
                        operations.push(backend.usernames.update({username: saveOptions.username}));
                    }
                    if (personalChannelChanged) {
                        operations.push(backend.profile.setPersonalChannel((saveOptions.personalChannelId || undefined)?.toPeerId(true)));
                    }
                    await Promise.all(operations);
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
        async load(source) {
                const version = ++requestVersion;
                loaded = false;
                failed = false;
                emit();
                try {
                    const nextBot = await Promise.resolve(source);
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
