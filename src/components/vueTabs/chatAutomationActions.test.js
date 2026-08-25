import '@helpers/peerIdPolyfill';
import {describe, expect, it, vi} from 'vitest';
import {createChatAutomationRecipientsPayload} from '@components/vueTabs/chatAutomationActions';

describe('chat automation navigation actions', () => {
  it('creates a Vue add-members payload with categories and selected peers', () => {
    const onSelected = vi.fn();
    const payload = createChatAutomationRecipientsPayload({
      excludeUsersOnly: false,
      selectedUserIds: [11],
      selectedExtras: ['contacts'],
      categoryKeys: ['newChats', 'contacts', 'nonContacts']
    }, onSelected);

    expect(payload).toMatchObject({
      title: 'ChatAutomation.SelectChats',
      type: 'privacy',
      skippable: true,
      selectedPeerIds: [11..toPeerId(false)],
      limit: 100
    });
    expect(payload.extraCategories.map(({key}) => key)).toEqual(['newChats', 'contacts', 'nonContacts']);
    const extras = new Set(['contacts']);
    payload.takeOut([12..toPeerId(false)], extras);
    expect(onSelected).toHaveBeenCalledWith([12..toPeerId(false)], extras);
  });

  it('limits secondary exclusions to users and omits categories', () => {
    const payload = createChatAutomationRecipientsPayload({
      excludeUsersOnly: true,
      selectedUserIds: [22],
      selectedExtras: [],
      categoryKeys: []
    }, vi.fn());
    expect(payload).toMatchObject({
      title: 'ChatAutomation.ExcludedChats',
      extraCategories: undefined,
      extraCategoriesSectionLangKey: undefined,
      filterPeerTypeBy: ['isRegularUser']
    });
  });
});
