var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
export function validateNewGroupFields(title, isGeoChat, address, latitude, longitude) {
    const titleValid = !!title.trim() && [...title].length <= 128;
    const locationValid = !isGeoChat || (!!(address === null || address === void 0 ? void 0 : address.trim()) && latitude !== undefined && longitude !== undefined);
    return {
        titleValid,
        locationValid,
        canSubmit: titleValid && locationValid
    };
}
export function createNewGroupController(options) {
    let submitting = false;
    let disposed = false;
    return {
        isSubmitting: () => submitting,
        submit(submission) {
            return __awaiter(this, void 0, void 0, function* () {
                var _a, _b, _c;
                if (disposed || submitting)
                    return false;
                const validation = validateNewGroupFields(submission.title, submission.isGeoChat, submission.address, submission.latitude, submission.longitude);
                if (!validation.canSubmit)
                    return false;
                submitting = true;
                try {
                    const userIds = submission.userIds;
                    let resultPromise;
                    if (submission.isGeoChat) {
                        resultPromise = options.handleChannelsTooMuch(() => options.managers.createChannel({
                            title: submission.title,
                            about: '',
                            geo_point: {
                                _: 'inputGeoPoint',
                                lat: submission.latitude,
                                long: submission.longitude
                            },
                            address: submission.address,
                            megagroup: true
                        })).then((chatId) => __awaiter(this, void 0, void 0, function* () {
                            return ({
                                chatId,
                                missingInvitees: userIds.length ? yield options.managers.inviteToChannel(chatId, userIds.map((userId) => userId.toPeerId(false))) : []
                            });
                        }));
                    }
                    else if (submission.asChannel) {
                        resultPromise = options.handleChannelsTooMuch(() => options.managers.createChannel({
                            megagroup: true,
                            title: submission.title,
                            about: ''
                        })).then((chatId) => __awaiter(this, void 0, void 0, function* () {
                            return ({
                                chatId,
                                missingInvitees: userIds.length ? yield options.managers.inviteToChannel(chatId, userIds.map((userId) => userId.toPeerId(false))) : []
                            });
                        }));
                    }
                    else {
                        resultPromise = options.managers.createChat(submission.title, userIds).then((result) => ({
                            chatId: result.chatId,
                            missingInvitees: result.missingInvitees
                        }));
                    }
                    const result = yield resultPromise;
                    if (submission.uploadAvatar) {
                        void Promise.resolve()
                            .then(() => submission.uploadAvatar.file())
                            .then((inputFile) => options.managers.editPhoto(result.chatId, inputFile))
                            .catch((error) => { var _a; return (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, error); });
                    }
                    yield ((_a = options.onCreate) === null || _a === void 0 ? void 0 : _a.call(options, result.chatId));
                    options.close();
                    if (options.openAfter) {
                        yield ((_b = options.navigation) === null || _b === void 0 ? void 0 : _b.openChat(result.chatId));
                    }
                    yield options.handleMissingInvitees(result.chatId, result.missingInvitees);
                    return true;
                }
                catch (error) {
                    (_c = options.onError) === null || _c === void 0 ? void 0 : _c.call(options, error);
                    return false;
                }
                finally {
                    submitting = false;
                }
            });
        },
        dispose() {
            disposed = true;
        }
    };
}
