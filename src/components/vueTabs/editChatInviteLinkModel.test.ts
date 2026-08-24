import type {ExportedChatInvite} from '@layer';
import {createEditChatInviteLinkController, getEditChatInviteLinkInitialDraft, normalizeEditChatInviteLinkDraft} from '@components/vueTabs/editChatInviteLinkModel';

function invite() {
  return {
    _: 'chatInviteExported',
    link: 'https://t.me/+existing',
    title: 'Existing',
    admin_id: 10,
    date: 100,
    start_date: 100,
    usage: 3,
    usage_limit: 10,
    pFlags: {request_needed: true}
  } as unknown as ExportedChatInvite.chatInviteExported;
}

describe('editChatInviteLinkModel', () => {
  it('normalizes drafts and keeps remaining usage separate from server usage', () => {
    const initial = getEditChatInviteLinkInitialDraft(invite());
    expect(initial).toMatchObject({title: 'Existing', usageLimit: 7, requestNeeded: true});
    expect(normalizeEditChatInviteLinkDraft({
      title: '  New title ',
      expireDate: 15.8,
      usageLimit: 20000,
      requestNeeded: false,
      stars: 12.9
    })).toEqual({
      title: 'New title',
      expireDate: 15,
      usageLimit: 9999,
      requestNeeded: false,
      stars: 12
    });
  });

  it('uses export for new links and edit for existing links, then finishes once', async() => {
    const exported = {...invite(), link: 'https://t.me/+new', title: 'New'};
    const exportChatInvite = vi.fn(async() => exported);
    const editExportedChatInvite = vi.fn(async() => ({invite: {...invite(), title: 'Updated'}}));
    const finished = vi.fn();
    const close = vi.fn();
    const managers = {
      appChatsManager: {isBroadcast: async() => true},
      appChatInvitesManager: {exportChatInvite, editExportedChatInvite}
    } as any;
    const create = createEditChatInviteLinkController({
      payload: {chatId: 77 as ChatId},
      managers,
      onFinish: finished,
      close
    });
    const created = await create.save({title: 'New', requestNeeded: false, stars: 50});
    expect(created).toBe(exported);
    expect(exportChatInvite).toHaveBeenCalledWith(expect.objectContaining({chatId: 77, title: 'New', stars: 50}));
    expect(finished).toHaveBeenCalledWith(exported);
    expect(close).toHaveBeenCalledTimes(1);
    create.dispose();

    const edit = createEditChatInviteLinkController({
      payload: {chatId: 77 as ChatId, invite: invite()},
      managers,
      close
    });
    await edit.save({title: 'Updated', requestNeeded: true, usageLimit: 4});
    expect(editExportedChatInvite).toHaveBeenCalledWith(expect.objectContaining({
      chatId: 77,
      link: 'https://t.me/+existing',
      title: 'Updated',
      usageLimit: 4
    }));
    edit.dispose();
  });
});
