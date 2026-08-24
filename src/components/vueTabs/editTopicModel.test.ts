import type {ForumTopic} from '@layer';
import {
  createEditTopicController,
  validateEditTopicDraft
} from '@components/vueTabs/editTopicModel';

describe('editTopicModel', () => {
  it('validates title length and detects changed topic fields', () => {
    const original = {
      _: 'forumTopic',
      id: 3,
      title: 'Announcements',
      icon_color: 0x6fb9f0,
      icon_emoji_id: 1,
      pFlags: {hidden: false}
    } as unknown as ForumTopic.forumTopic;

    expect(validateEditTopicDraft({title: '', iconColor: original.icon_color, iconEmojiId: 1, hidden: true}, original).canSave).toBe(false);
    expect(validateEditTopicDraft({title: 'Announcements', iconColor: original.icon_color, iconEmojiId: 1, hidden: false}, original).canSave).toBe(true);
    expect(validateEditTopicDraft({title: 'a'.repeat(71), iconColor: 1}, undefined).titleValid).toBe(false);
  });

  it('creates a topic, closes the tab, and opens the new thread', async() => {
    const createForumTopic = vi.fn(async() => 19);
    const close = vi.fn();
    const openTopic = vi.fn();
    const controller = createEditTopicController({
      managers: {
        messagesManager: {createForumTopic, editForumTopic: vi.fn()},
        dialogsStorage: {getForumTopic: vi.fn()}
      },
      payload: {peerId: 11},
      close,
      navigation: {openTopic}
    });

    expect(await controller.save({title: 'General', iconColor: 1})).toBe(true);
    expect(createForumTopic).toHaveBeenCalledWith({peerId: 11, iconColor: 1, iconEmojiId: undefined, title: 'General'});
    expect(close).toHaveBeenCalledOnce();
    expect(openTopic).toHaveBeenCalledWith(11, 19);
  });
});
