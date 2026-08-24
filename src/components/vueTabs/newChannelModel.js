var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
function textLength(value) {
    return [...value].length;
}
export function validateNewChannelFields(title, about) {
    const titleValid = !!title.trim() && textLength(title) <= 128;
    const aboutValid = textLength(about) <= 255;
    return {
        titleValid,
        aboutValid,
        canSubmit: titleValid && aboutValid
    };
}
export function createNewChannelController(options) {
    let submitting = false;
    let disposed = false;
    return {
        isSubmitting: () => submitting,
        submit(submission) {
            return __awaiter(this, void 0, void 0, function* () {
                var _a, _b;
                if (disposed || submitting || !validateNewChannelFields(submission.title, submission.about).canSubmit) {
                    return false;
                }
                submitting = true;
                try {
                    const channelId = yield options.handleChannelsTooMuch(() => options.managers.createChannel({
                        title: submission.title,
                        about: submission.about,
                        broadcast: true
                    }));
                    if (submission.uploadAvatar) {
                        void Promise.resolve()
                            .then(() => submission.uploadAvatar.file())
                            .then((inputFile) => options.managers.editPhoto(channelId, inputFile))
                            .catch((error) => { var _a; return (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, error); });
                    }
                    yield ((_a = options.onCreate) === null || _a === void 0 ? void 0 : _a.call(options, channelId));
                    if (!options.openAfter) {
                        options.close();
                        return true;
                    }
                    void Promise.resolve(options.openChannel(channelId)).catch((error) => { var _a; return (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, error); });
                    return true;
                }
                catch (error) {
                    (_b = options.onError) === null || _b === void 0 ? void 0 : _b.call(options, error);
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
