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
        async save(draft, original) {
                var _a, _b;
                if (disposed || saving || !validateEditTopicDraft(draft, original).canSave)
                    return false;
                saving = true;
                try {
                    if (options.payload.threadId) {
                        await options.managers.messagesManager.editForumTopic({
                            peerId: options.payload.peerId,
                            topicId: options.payload.threadId,
                            title: draft.title,
                            iconEmojiId: draft.iconEmojiId || 0,
                            hidden: draft.hidden
                        });
                        options.close();
                    }
                    else {
                        const threadId = await options.managers.messagesManager.createForumTopic({
                            peerId: options.payload.peerId,
                            iconColor: draft.iconColor,
                            iconEmojiId: draft.iconEmojiId,
                            title: draft.title
                        });
                        options.close();
                        await ((_a = options.navigation) === null || _a === void 0 ? void 0 : _a.openTopic(options.payload.peerId, threadId));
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
            },
        dispose() {
            disposed = true;
        }
    };
}
