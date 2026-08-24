var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
export function validateEditTopicDraft(draft, original) {
    const titleValid = !!draft.title.trim() && [...draft.title].length <= 70;
    const changed = !original ||
        draft.title !== original.title ||
        draft.iconColor !== original.icon_color ||
        draft.iconEmojiId !== original.icon_emoji_id ||
        (draft.hidden !== undefined && draft.hidden !== !original.pFlags.hidden);
    return { titleValid, changed, canSave: titleValid && changed };
}
export function createEditTopicController(options) {
    let disposed = false;
    let saving = false;
    return {
        isSaving: () => saving,
        save(draft, original) {
            return __awaiter(this, void 0, void 0, function* () {
                var _a, _b;
                if (disposed || saving || !validateEditTopicDraft(draft, original).canSave)
                    return false;
                saving = true;
                try {
                    if (options.payload.threadId) {
                        yield options.managers.messagesManager.editForumTopic({
                            peerId: options.payload.peerId,
                            topicId: options.payload.threadId,
                            title: draft.title,
                            iconEmojiId: draft.iconEmojiId || 0,
                            hidden: draft.hidden
                        });
                        options.close();
                    }
                    else {
                        const threadId = yield options.managers.messagesManager.createForumTopic({
                            peerId: options.payload.peerId,
                            iconColor: draft.iconColor,
                            iconEmojiId: draft.iconEmojiId,
                            title: draft.title
                        });
                        options.close();
                        yield ((_a = options.navigation) === null || _a === void 0 ? void 0 : _a.openTopic(options.payload.peerId, threadId));
                    }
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
