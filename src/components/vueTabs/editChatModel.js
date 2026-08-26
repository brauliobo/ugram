import hasRights from '@appManagers/utils/chats/hasRights';
function isChannel(chat) {
    return chat._ === 'channel';
}
function getChannelColor(chat) {
    const color = chat === null || chat === void 0 ? void 0 : chat.color;
    return color && typeof color === 'object' ? color.color : color;
}
function channelFullHiddenPrehistory(chatFull) {
    return (chatFull === null || chatFull === void 0 ? void 0 : chatFull._) === 'channelFull' && !!chatFull.pFlags.hidden_prehistory;
}
function getChannelLocation(chatFull) {
    var _a;
    const location = chatFull === null || chatFull === void 0 ? void 0 : chatFull.location;
    const geoPoint = location === null || location === void 0 ? void 0 : location.geo_point;
    if ((location === null || location === void 0 ? void 0 : location._) !== 'channelLocation' || !geoPoint) {
        return;
    }
    return {
        latitude: geoPoint.lat,
        longitude: geoPoint.long,
        address: ((_a = location.address) !== null && _a !== void 0 ? _a : '').trim()
    };
}
function getLocationDraft(address, latitude, longitude) {
    const nextAddress = address.trim();
    const hasValues = !!nextAddress || !!latitude.trim() || !!longitude.trim();
    if (!hasValues) {
        return {value: undefined, valid: true};
    }
    const nextLatitude = Number(latitude);
    const nextLongitude = Number(longitude);
    const valid = Number.isFinite(nextLatitude) && nextLatitude >= -90 && nextLatitude <= 90 &&
        Number.isFinite(nextLongitude) && nextLongitude >= -180 && nextLongitude <= 180;
    return {
        value: valid ? {latitude: nextLatitude, longitude: nextLongitude, address: nextAddress} : undefined,
        valid
    };
}
function locationsEqual(first, second) {
    if (!first || !second) {
        return !first && !second;
    }
    return first.latitude === second.latitude &&
        first.longitude === second.longitude &&
        first.address === second.address;
}
function toChannelLocation(location) {
    if (!location) {
        return;
    }
    return {
        _: 'channelLocation',
        geo_point: {
            _: 'geoPoint',
            lat: location.latitude,
            long: location.longitude
        },
        address: location.address
    };
}
export function canSaveEditChat(snapshot) {
    if (!snapshot.chat || !snapshot.chatFull || snapshot.isSaving || !snapshot.title.trim())
        return false;
    if (snapshot.locationValid === false)
        return false;
    return snapshot.title !== snapshot.chat.title ||
        snapshot.about !== (snapshot.chatFull.about || '') ||
        !!snapshot.locationChanged && !!snapshot.canChangeLocation;
}
export function createEditChatController(options) {
    const listeners = new Set();
    let disposed = false;
    let isLoading = false;
    let isSaving = false;
    let status = 'loading';
    let chat;
    let chatFull;
    let title = '';
    let about = '';
    let isBroadcastValue = false;
    let topics = false;
    let autotranslation = false;
    let signatures = false;
    let signatureProfiles = false;
    let chatHistory = false;
    let locationAddress = '';
    let locationLatitude = '';
    let locationLongitude = '';
    let channelColor;
    let emojiStatus;
    let error;
    const getSnapshot = () => {
        const currentChat = chat;
        const channel = (currentChat === null || currentChat === void 0 ? void 0 : currentChat._) === 'channel' ? currentChat : undefined;
        const isAdmin = !!currentChat && hasRights(currentChat, 'just_admin');
        const canChangeInfo = !!currentChat && hasRights(currentChat, 'change_info');
        const canChangeType = !!currentChat && hasRights(currentChat, 'change_type');
        const canManageInviteLinks = !!currentChat && hasRights(currentChat, 'invite_links');
        const canDeleteChat = !!currentChat && hasRights(currentChat, 'delete_chat');
        const canInviteUsers = !!currentChat && hasRights(currentChat, 'invite_users');
        const isForum = !!(channel === null || channel === void 0 ? void 0 : channel.pFlags.forum);
        const showTopics = !!currentChat &&
            hasRights(currentChat, 'toggle_forum') &&
            !isBroadcastValue &&
            (isForum || (((channel === null || channel === void 0 ? void 0 : channel.participants_count) || 0) > 0));
        const storedLocation = getChannelLocation(chatFull);
        const locationDraft = getLocationDraft(locationAddress, locationLatitude, locationLongitude);
        return {
            status,
            isLoading,
            isSaving,
            chatId: options.payload.chatId,
            chat: currentChat,
            chatFull,
            title,
            about,
            isBroadcast: isBroadcastValue,
            isChannel: !!channel,
            isForum,
            canChangeInfo,
            canChangeType,
            canManageInviteLinks,
            canDeleteChat,
            canInviteUsers,
            isAdmin,
            showTopics,
            canChangeLocation: !!channel && canChangeInfo,
            canChangeAppearance: !!channel && canChangeInfo,
            channelColor,
            emojiStatus,
            locationAddress,
            locationLatitude,
            locationLongitude,
            locationValid: locationDraft.valid,
            locationChanged: !locationsEqual(locationDraft.value, storedLocation),
            hasLocation: !!storedLocation,
            topics,
            autotranslation,
            signatures,
            signatureProfiles,
            chatHistory,
            error
        };
    };
    const emit = () => {
        if (disposed)
            return;
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const updateFlags = () => {
        const channel = (chat === null || chat === void 0 ? void 0 : chat._) === 'channel' ? chat : undefined;
        topics = !!(channel === null || channel === void 0 ? void 0 : channel.pFlags.forum);
        autotranslation = !!(channel === null || channel === void 0 ? void 0 : channel.pFlags.autotranslation);
        signatures = !!(channel === null || channel === void 0 ? void 0 : channel.pFlags.signatures);
        signatureProfiles = signatures && !!(channel === null || channel === void 0 ? void 0 : channel.pFlags.signature_profiles);
        chatHistory = !!channel && !channelFullHiddenPrehistory(chatFull);
    };
    const runToggle = async(action, revert) => {
        var _a;
        try {
            await action();
            emit();
            return true;
        }
        catch (error) {
            revert();
            (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, error);
            emit();
            return false;
        }
    };
    return {
        getSnapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(getSnapshot());
            return () => listeners.delete(listener);
        },
        async load() {
                var _a;
                if (disposed)
                    return false;
                isLoading = true;
                status = 'loading';
                emit();
                try {
                    const [loadedChat, loadedFull, broadcast] = await Promise.all([
                        options.managers.appChatsManager.getChat(options.payload.chatId),
                        options.managers.appProfileManager.getChatFull(options.payload.chatId, true),
                        options.managers.appChatsManager.isBroadcast(options.payload.chatId)
                    ]);
                    if (disposed)
                        return false;
                    chat = loadedChat;
                    chatFull = loadedFull;
                    isBroadcastValue = broadcast;
                    title = chat.title;
                    about = chatFull.about || '';
                    channelColor = getChannelColor(chat);
                    emojiStatus = chat.emoji_status;
                    const location = getChannelLocation(chatFull);
                    locationAddress = location ? location.address : '';
                    locationLatitude = location ? String(location.latitude) : '';
                    locationLongitude = location ? String(location.longitude) : '';
                    updateFlags();
                    isLoading = false;
                    status = 'ready';
                    emit();
                    return true;
                }
                catch (nextError) {
                    error = nextError;
                    isLoading = false;
                    status = 'error';
                    (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, nextError);
                    emit();
                    return false;
                }
            },
        setTitle(value) {
            title = value;
            emit();
        },
        setAbout(value) {
            about = value;
            emit();
        },
        setLocationAddress(value) {
            locationAddress = value;
            emit();
        },
        setLocationLatitude(value) {
            locationLatitude = value;
            emit();
        },
        setLocationLongitude(value) {
            locationLongitude = value;
            emit();
        },
        clearLocation() {
            locationAddress = '';
            locationLatitude = '';
            locationLongitude = '';
            emit();
        },
        async updateChannelColor(value) {
            const nextColor = value === '' || value === undefined ? undefined : Number(value);
            if (nextColor !== undefined && (!Number.isInteger(nextColor) || nextColor < 0 || nextColor > 6)) {
                return false;
            }
            const previous = channelColor;
            channelColor = nextColor;
            emit();
            return runToggle(() => Promise.resolve(options.managers.appChatsManager.updateColor(options.payload.chatId, {color: nextColor})), () => channelColor = previous);
        },
        async updateEmojiStatus(value) {
            const previous = emojiStatus;
            emojiStatus = value && value._ === 'emojiStatusEmpty' ? undefined : value;
            emit();
            return runToggle(() => Promise.resolve(options.managers.appChatsManager.updateEmojiStatus(options.payload.chatId, value)), () => emojiStatus = previous);
        },
        async save() {
                var _a;
                const snapshot = getSnapshot();
                if (!canSaveEditChat(snapshot))
                    return false;
                isSaving = true;
                emit();
                try {
                    const saves = [];
                    if (title !== snapshot.chat.title)
                        saves.push(Promise.resolve(options.managers.appChatsManager.editTitle(options.payload.chatId, title)));
                    if (about !== (snapshot.chatFull.about || ''))
                        saves.push(Promise.resolve(options.managers.appChatsManager.editAbout(options.payload.chatId, about)));
                    const locationDraft = getLocationDraft(locationAddress, locationLatitude, locationLongitude);
                    if (snapshot.locationChanged && snapshot.canChangeLocation) {
                        saves.push(Promise.resolve(options.managers.appChatsManager.editLocation(options.payload.chatId, locationDraft.value)));
                    }
                    await Promise.all(saves);
                    if (snapshot.locationChanged && snapshot.canChangeLocation) {
                        if (locationDraft.value) {
                            chatFull.location = toChannelLocation(locationDraft.value);
                        }
                        else {
                            delete chatFull.location;
                        }
                    }
                    isSaving = false;
                    emit();
                    return true;
                }
                catch (nextError) {
                    isSaving = false;
                    (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, nextError);
                    emit();
                    return false;
                }
            },
        async toggleTopics(enabled) {
                const previous = topics;
                topics = enabled;
                emit();
                return runToggle(() => Promise.resolve(options.managers.appChatsManager.toggleForum(options.payload.chatId, enabled)), () => topics = previous);
            },
        async toggleAutotranslation(enabled) {
                const previous = autotranslation;
                autotranslation = enabled;
                emit();
                return runToggle(() => Promise.resolve(options.managers.appChatsManager.toggleAutotranslation(options.payload.chatId, enabled)), () => autotranslation = previous);
            },
        async toggleSignatures(enabled, profiles) {
                const previous = [signatures, signatureProfiles];
                signatures = enabled;
                signatureProfiles = profiles;
                emit();
                return runToggle(() => Promise.resolve(options.managers.appChatsManager.toggleSignatures(options.payload.chatId, enabled, profiles)), () => {
                    signatures = previous[0];
                    signatureProfiles = previous[1];
                });
            },
        async toggleChatHistory(enabled) {
                const previous = chatHistory;
                chatHistory = enabled;
                emit();
                return runToggle(() => Promise.resolve(options.managers.appChatsManager.togglePreHistoryHidden(options.payload.chatId, !enabled)), () => chatHistory = previous);
            },
        dispose() {
            disposed = true;
            listeners.clear();
        }
    };
}
