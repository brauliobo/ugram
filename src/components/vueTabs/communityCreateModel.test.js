import '@helpers/peerIdPolyfill';
import {createCommunityCreateController, validateCommunityTitle} from '@components/vueTabs/communityCreateModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createOptions(overrides = {}) {
  const managers = ((__m) => { mockBackend({communities: {...__m.appCommunitiesManager}, chats: {...__m.appChatsManager}}); return __m; })({
    appCommunitiesManager: {
      createCommunity: vi.fn().mockResolvedValue(50),
      togglePeerLink: vi.fn().mockResolvedValue({status: 'linked'}),
      editDefaultBannedRightsMode: vi.fn().mockResolvedValue(undefined)
    },
    appChatsManager: {
      editTitle: vi.fn().mockResolvedValue(undefined),
      editPhoto: vi.fn().mockResolvedValue(undefined)
    }
  });
  return {
    peerId: 20..toPeerId(true),
    managers,
    isAlive: () => true,
    openEditCommunity: vi.fn().mockResolvedValue(undefined),
    notify: vi.fn(),
    ...overrides
  };
}

describe('communityCreateModel', () => {
  it('validates trimmed names by Unicode code point', () => {
    expect(validateCommunityTitle('  Community  ')).toBe(true);
    expect(validateCommunityTitle('')).toBe(false);
    expect(validateCommunityTitle('😀'.repeat(128))).toBe(true);
    expect(validateCommunityTitle('😀'.repeat(129))).toBe(false);
  });

  it('creates a community, persists its mode, and opens edit', async() => {
    const options = createOptions();
    const controller = createCommunityCreateController(options);
    await expect(controller.submit({
      title: '  New community  ',
      visibility: 'visible',
      mode: 'admins',
      hasAvatarPreview: false
    })).resolves.toBe(true);
    expect(options.managers.appCommunitiesManager.createCommunity).toHaveBeenCalledWith({
      title: 'New community',
      peerId: 20..toPeerId(true),
      hidden: false
    });
    expect(options.managers.appChatsManager.editTitle).not.toHaveBeenCalled();
    expect(options.managers.appCommunitiesManager.editDefaultBannedRightsMode).toHaveBeenCalledWith(50, 'admins');
    expect(options.openEditCommunity).toHaveBeenCalledWith(50);
    expect(options.notify).toHaveBeenCalledWith('Community.Created');
  });

  it('saves an avatar and a visibility change made while creation is in flight', async() => {
    let resolveCreate;
    const options = createOptions();
    options.managers.appCommunitiesManager.createCommunity.mockReturnValue(new Promise((resolve) => resolveCreate = resolve));
    options.managers.appCommunitiesManager.togglePeerLink.mockResolvedValue({status: 'requested'});
    const upload = {
      file: vi.fn().mockResolvedValue({_: 'inputFile'}),
      video: vi.fn().mockResolvedValue(undefined)
    };
    const controller = createCommunityCreateController(options);
    const draft = {
      title: 'Community',
      visibility: 'visible',
      mode: 'all',
      hasAvatarPreview: true
    };
    const submission = controller.submit(() => draft, () => upload);
    draft.visibility = 'hidden';
    resolveCreate(50);
    await expect(submission).resolves.toBe(true);
    expect(options.managers.appChatsManager.editPhoto).toHaveBeenCalledWith(50, {
      file: {_: 'inputFile'},
      video: undefined,
      videoStartTs: undefined
    });
    expect(options.managers.appCommunitiesManager.togglePeerLink).toHaveBeenCalledWith({
      communityId: 50,
      peerId: 20..toPeerId(true),
      action: 'hidden'
    });
    expect(options.notify).toHaveBeenCalledWith('Community.RequestSent');
  });

  it('stops after creation when the tab is disposed and exposes failures to subscribers', async() => {
    let alive = true;
    let resolveCreate;
    const options = createOptions({isAlive: () => alive});
    options.managers.appCommunitiesManager.createCommunity.mockReturnValue(new Promise((resolve) => resolveCreate = resolve));
    const controller = createCommunityCreateController(options);
    const snapshots = [];
    controller.subscribe((snapshot) => snapshots.push(snapshot));
    const submission = controller.submit({title: 'Community', visibility: 'visible', mode: 'all', hasAvatarPreview: false});
    alive = false;
    resolveCreate(50);
    await expect(submission).resolves.toBe(false);
    expect(options.openEditCommunity).not.toHaveBeenCalled();

    alive = true;
    options.managers.appCommunitiesManager.createCommunity.mockRejectedValue(new Error('failed'));
    const failed = createCommunityCreateController(options);
    const failedSnapshots = [];
    failed.subscribe((snapshot) => failedSnapshots.push(snapshot));
    await expect(failed.submit({title: 'Retry', visibility: 'visible', mode: 'all', hasAvatarPreview: false})).resolves.toBe(false);
    expect(failedSnapshots.at(-1)).toMatchObject({submitting: false, error: expect.any(Error)});
    expect(options.notify).toHaveBeenCalledWith('Error.AnError');
    expect(snapshots.some((snapshot) => snapshot.submitting)).toBe(true);
  });
});
