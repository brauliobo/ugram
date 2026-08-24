import type {ForumTopic} from '@layer';
import type {UiManagers} from '@/vue/adapters/managers';

export type EditTopicManagers = {
  messagesManager: Pick<UiManagers['appMessagesManager'], 'editForumTopic' | 'createForumTopic'>,
  dialogsStorage: Pick<UiManagers['dialogsStorage'], 'getForumTopic'>
};

export type EditTopicPayload = {
  peerId: PeerId,
  threadId?: number
};

export type EditTopicNavigation = {
  openTopic: (peerId: PeerId, threadId: number) => MaybePromise<void>
};

export type EditTopicDraft = {
  title: string,
  iconColor: number,
  iconEmojiId?: Long,
  hidden?: boolean
};

export function validateEditTopicDraft(draft: EditTopicDraft, original?: ForumTopic.forumTopic) {
  const titleValid = !!draft.title.trim() && [...draft.title].length <= 70;
  const changed = !original ||
    draft.title !== original.title ||
    draft.iconColor !== original.icon_color ||
    draft.iconEmojiId !== original.icon_emoji_id ||
    (draft.hidden !== undefined && draft.hidden !== !original.pFlags.hidden);

  return {titleValid, changed, canSave: titleValid && changed};
}

export function createEditTopicController(options: {
  managers: EditTopicManagers,
  payload: EditTopicPayload,
  close: () => unknown,
  navigation?: EditTopicNavigation,
  onError?: (error: unknown) => void
}) {
  let disposed = false;
  let saving = false;

  return {
    isSaving: () => saving,

    async save(draft: EditTopicDraft, original?: ForumTopic.forumTopic) {
      if(disposed || saving || !validateEditTopicDraft(draft, original).canSave) return false;

      saving = true;
      try {
        if(options.payload.threadId) {
          await options.managers.messagesManager.editForumTopic({
            peerId: options.payload.peerId,
            topicId: options.payload.threadId,
            title: draft.title,
            iconEmojiId: draft.iconEmojiId || 0,
            hidden: draft.hidden
          });
          options.close();
        } else {
          const threadId = await options.managers.messagesManager.createForumTopic({
            peerId: options.payload.peerId,
            iconColor: draft.iconColor,
            iconEmojiId: draft.iconEmojiId,
            title: draft.title
          });
          options.close();
          await options.navigation?.openTopic(options.payload.peerId, threadId);
        }
        return true;
      } catch(error) {
        options.onError?.(error);
        return false;
      } finally {
        saving = false;
      }
    },

    dispose() {
      disposed = true;
    }
  };
}
