var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
function areTextWithEntitiesEqual(left, right) {
    if ((left === null || left === void 0 ? void 0 : left.text) !== (right === null || right === void 0 ? void 0 : right.text))
        return false;
    const leftEntities = (left === null || left === void 0 ? void 0 : left.entities) || [];
    const rightEntities = (right === null || right === void 0 ? void 0 : right.entities) || [];
    if (leftEntities.length !== rightEntities.length)
        return false;
    return leftEntities.every((entity, index) => {
        const other = rightEntities[index];
        return JSON.stringify(entity) === JSON.stringify(other);
    });
}
export function isEditContactDirty(draft, data) {
    var _a;
    return draft.firstName !== data.originalFirstName ||
        draft.lastName !== data.originalLastName ||
        (draft.note !== undefined && !areTextWithEntitiesEqual(draft.note, (_a = data.fullUser) === null || _a === void 0 ? void 0 : _a.note));
}
function canSharePhone(phonePrivacy, userId) {
    return phonePrivacy.some((rule) => rule._ === 'privacyValueDisallowAll') &&
        !phonePrivacy.some((rule) => rule._ === 'privacyValueAllowUsers' && rule.users.includes(userId));
}
export function loadEditContactData(peerId, managers) {
    return __awaiter(this, void 0, void 0, function* () {
        const userId = peerId.toUserId();
        const [isContact, phonePrivacy, user, fullUser] = yield Promise.all([
            managers.usersManager.isContact(userId),
            managers.privacyManager.getPrivacy('inputPrivacyKeyPhoneNumber'),
            managers.usersManager.getUser(userId),
            managers.profileManager.getProfile(userId)
        ]);
        const isNew = !isContact;
        const notificationsEnabled = isNew ? true : !(yield managers.notificationsManager.isPeerLocalMuted({
            peerId,
            respectType: false
        }));
        return {
            peerId,
            userId,
            user: user,
            fullUser: fullUser,
            isNew,
            phonePrivacy,
            notificationsEnabled,
            originalFirstName: isNew ? '' : user.first_name || '',
            originalLastName: isNew ? '' : user.last_name || ''
        };
    });
}
export function shouldSharePhone(data) {
    return data.isNew && canSharePhone(data.phonePrivacy, data.userId);
}
export function createEditContactController(options) {
    let saving = false;
    let disposed = false;
    return {
        isSaving: () => saving,
        save(draft, data) {
            return __awaiter(this, void 0, void 0, function* () {
                var _a, _b;
                if (disposed || saving || !isEditContactDirty(draft, data))
                    return false;
                saving = true;
                try {
                    yield options.managers.usersManager.addContact(data.userId, draft.firstName, draft.lastName, data.user.phone || '', draft.sharePhone);
                    if (draft.note !== undefined && !areTextWithEntitiesEqual(draft.note, (_a = data.fullUser) === null || _a === void 0 ? void 0 : _a.note)) {
                        yield options.managers.profileManager.updateUserNote(data.userId, draft.note);
                    }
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
        deleteContact() {
            return __awaiter(this, void 0, void 0, function* () {
                var _a;
                if (disposed || saving)
                    return false;
                saving = true;
                try {
                    yield options.managers.usersManager.deleteContacts([options.data.userId]);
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
        toggleNotifications() {
            return __awaiter(this, void 0, void 0, function* () {
                if (disposed)
                    return;
                yield options.managers.messagesManager.togglePeerMute({ peerId: options.data.peerId });
            });
        },
        refreshProfile() {
            return __awaiter(this, void 0, void 0, function* () {
                if (disposed)
                    return;
                yield options.managers.profileManager.refreshFullPeer(options.data.peerId);
                if (disposed)
                    return;
                const fullUser = yield options.managers.profileManager.getProfile(options.data.userId);
                return fullUser;
            });
        },
        dispose() {
            disposed = true;
        }
    };
}
