import {beforeEach, describe, expect, it, vi} from 'vitest';

vi.mock('@lib/appDownloadManager', () => ({default: {downloadMediaURL: vi.fn()}}));
vi.mock('@lib/apiManagerProxy', () => ({default: {getPeer: vi.fn(), invokeVoid: vi.fn()}}));
vi.mock('@lib/rootScope', () => ({default: {managers: {}}}));
import {createProfileDetailViewerController} from './profileDetailViewerController';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createPhoto(id, date = 100, extra = {}) {
  return {_: 'photo', date, id, sizes: [], ...extra};
}

function createSizedPhoto(id, extra = {}) {
  const thumbSmall = {_: 'photoSize', h: 160, size: 4200, type: 'a', w: 160};
  const thumbLarge = {_: 'photoSize', h: 640, size: 48000, type: 'c', w: 640};
  return {
    _: 'photo',
    date: 100,
    id,
    sizes: [
      {_: 'photoStrippedSize', bytes: new Uint8Array([1, 2]), type: 'i'},
      thumbSmall,
      thumbLarge
    ],
    ...extra
  };
}

function createDependencies() {
  const photos = new Map([
    ['photo-1', createPhoto('photo-1', 100)],
    ['photo-2', createPhoto('photo-2', 200)]
  ]);
  const managers = {
    appPhotosManager: {
      getPhoto: (id) => photos.get(id),
      getUserPhotos: async() => ({photos: ['photo-1', 'photo-2']})
    },
    appProfileManager: {getFullPhoto: async() => photos.get('photo-1')}
  };
  mockBackend({
    files: {
      getPhoto: (...a) => managers.appPhotosManager.getPhoto?.(...a)
    },
    profile: {
      getFullPhoto: (...a) => managers.appProfileManager.getFullPhoto?.(...a),
      getPhotos: ({cursor, limit} = {}) => managers.appPhotosManager.getUserPhotos?.(undefined, cursor, limit),
      deletePhotos: (...a) => managers.appProfileManager.deletePhotos?.(...a),
      updateProfilePhoto: (...a) => managers.appProfileManager.updateProfilePhoto?.(...a)
    },
    chats: {
      editPhoto: (...a) => managers.appChatsManager?.editPhoto?.(...a),
      hasRights: (...a) => managers.appChatsManager?.hasRights?.(...a)
    },
    messages: {
      getHistory: (...a) => managers.appMessagesManager?.getHistory?.(...a),
      getMessageByPeer: (...a) => managers.appMessagesManager?.getMessageByPeer?.(...a)
    }
  });
  return {
    downloadManager: {
      downloadMediaURL: vi.fn(async({media, thumb}) => `data:image/svg+xml,${media.id}${thumb?.type ? `:${thumb.type}` : ''}`)
    },
    getPeer: () => ({first_name: 'Selma', last_name: 'Santos'}),
    managers,
    photos
  };
}

describe('profile detail viewer controller', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('loads avatar photos, exposes navigation, and closes through the owner', async() => {
    const dependencies = createDependencies();
    const close = vi.fn();
    const peerId = Object.assign(42, {isUser: () => true, toUserId: () => 42});
    const controller = createProfileDetailViewerController({kind: 'avatar', onClose: close, peerId, photoId: 'photo-1'}, dependencies);
    await controller.refresh();
    expect(controller.getSnapshot()).toMatchObject({
      avatarLabel: 'Selma Santos',
      avatarPosition: '1 of 2',
      hasNext: true,
      hasPrevious: false,
      loading: false
    });
    controller.move(1);
    await new Promise((resolve) => setTimeout(resolve));
    expect(controller.getSnapshot()).toMatchObject({avatarPosition: '2 of 2', hasNext: false, hasPrevious: true});
    controller.handleKeydown(new KeyboardEvent('keydown', {key: 'Escape'}));
    expect(close).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  it('passes the best full-resolution PhotoSize thumb for user and channel photos', async() => {
    const userPhoto = createSizedPhoto('user-photo');
    const channelPhoto = createSizedPhoto('channel-photo');
    const dependencies = createDependencies();
    dependencies.photos.set('user-photo', userPhoto);
    dependencies.managers.appPhotosManager.getUserPhotos = async() => ({photos: ['user-photo']});

    const userController = createProfileDetailViewerController({kind: 'avatar', peerId: 42, photoId: 'user-photo'}, dependencies);
    await userController.refresh();
    expect(dependencies.downloadManager.downloadMediaURL).toHaveBeenCalledWith({
      media: userPhoto,
      thumb: userPhoto.sizes[2]
    });
    expect(userController.getSnapshot()).toMatchObject({
      avatarLabel: 'Selma Santos',
      avatarUrl: 'data:image/svg+xml,user-photo:c',
      loading: false,
      title: 'Selma Santos'
    });
    userController.dispose();

    dependencies.downloadManager.downloadMediaURL.mockClear();
    dependencies.getPeer = () => ({title: 'Ugram Announcements'});
    dependencies.managers.appProfileManager.getFullPhoto = vi.fn(async() => channelPhoto);
    const getUserPhotos = vi.fn(async() => ({photos: []}));
    dependencies.managers.appPhotosManager.getUserPhotos = getUserPhotos;

    const channelController = createProfileDetailViewerController({kind: 'avatar', peerId: -100123456}, dependencies);
    expect(channelController.getSnapshot()).toMatchObject({
      avatarLabel: 'Ugram Announcements',
      loading: true,
      title: 'Ugram Announcements'
    });
    await channelController.refresh();
    expect(getUserPhotos).not.toHaveBeenCalled();
    expect(dependencies.managers.appProfileManager.getFullPhoto).toHaveBeenCalledWith(-100123456);
    expect(dependencies.downloadManager.downloadMediaURL).toHaveBeenCalledWith({
      media: channelPhoto,
      thumb: channelPhoto.sizes[2]
    });
    expect(channelController.getSnapshot()).toMatchObject({
      avatarLabel: 'Ugram Announcements',
      avatarUrl: 'data:image/svg+xml,channel-photo:c',
      loading: false,
      title: 'Ugram Announcements'
    });
    channelController.dispose();
  });

  it('falls back to getFullPhoto when getPhoto misses and preserves peer title on error', async() => {
    const channelPhoto = createSizedPhoto('channel-fallback');
    const dependencies = createDependencies();
    dependencies.getPeer = () => ({title: 'Design Channel'});
    dependencies.managers.appPhotosManager.getPhoto = vi.fn(async() => undefined);
    dependencies.managers.appProfileManager.getFullPhoto = vi.fn(async() => channelPhoto);

    const controller = createProfileDetailViewerController({kind: 'avatar', peerId: -100999, photoId: 'missing-id'}, dependencies);
    await controller.refresh();
    expect(dependencies.managers.appPhotosManager.getPhoto).toHaveBeenCalledWith('missing-id');
    expect(dependencies.managers.appProfileManager.getFullPhoto).toHaveBeenCalledWith(-100999);
    expect(controller.getSnapshot()).toMatchObject({
      avatarLabel: 'Design Channel',
      avatarUrl: 'data:image/svg+xml,channel-fallback:c',
      error: undefined,
      loading: false,
      title: 'Design Channel'
    });
    controller.dispose();

    dependencies.managers.appProfileManager.getFullPhoto = vi.fn(async() => undefined);
    const errorController = createProfileDetailViewerController({kind: 'avatar', peerId: -100999}, dependencies);
    await errorController.refresh();
    expect(errorController.getSnapshot()).toMatchObject({
      avatarLabel: 'Design Channel',
      loading: false,
      title: 'Design Channel'
    });
    expect(errorController.getSnapshot().error).toBeInstanceOf(Error);
    errorController.dispose();
  });

  it('loads animated profile photo video_sizes and degrades gracefully if video download fails', async() => {
    const videoPreview = {_: 'videoSize', size: 12000, type: 'p'};
    const videoFull = {_: 'videoSize', size: 64000, type: 'u'};
    const animatedPhoto = createSizedPhoto('animated-photo', {video_sizes: [videoPreview, videoFull]});
    const unpin = vi.fn();
    const pinObjectURL = vi.fn(() => unpin);
    const dependencies = createDependencies();
    dependencies.pinObjectURL = pinObjectURL;
    dependencies.managers.appProfileManager.getFullPhoto = async() => animatedPhoto;
    dependencies.downloadManager.downloadMediaURL = vi.fn(async({media, thumb}) => (
      thumb?._ === 'videoSize'
        ? `blob:https://ugram.local/${media.id}:${thumb.type}`
        : `data:image/svg+xml,${media.id}:${thumb.type}`
    ));

    const controller = createProfileDetailViewerController({kind: 'avatar', peerId: -10042}, dependencies);
    await controller.refresh();
    expect(dependencies.downloadManager.downloadMediaURL).toHaveBeenCalledWith({
      media: animatedPhoto,
      thumb: animatedPhoto.sizes[2]
    });
    expect(dependencies.downloadManager.downloadMediaURL).toHaveBeenCalledWith({
      media: animatedPhoto,
      thumb: videoFull
    });
    expect(controller.getSnapshot()).toMatchObject({
      avatarUrl: 'data:image/svg+xml,animated-photo:c',
      avatarVideoUrl: 'blob:https://ugram.local/animated-photo:u',
      error: undefined,
      loading: false
    });
    expect(pinObjectURL).toHaveBeenCalledWith('blob:https://ugram.local/animated-photo:u');
    controller.dispose();
    expect(unpin).toHaveBeenCalledTimes(1);

    dependencies.downloadManager.downloadMediaURL = vi.fn(async({media, thumb}) => {
      if(thumb?._ === 'videoSize') throw new Error('video download failed');
      return `data:image/svg+xml,${media.id}:${thumb.type}`;
    });
    const fallbackController = createProfileDetailViewerController({kind: 'avatar', peerId: -10042}, dependencies);
    await fallbackController.refresh();
    expect(fallbackController.getSnapshot()).toMatchObject({
      avatarUrl: 'data:image/svg+xml,animated-photo:c',
      avatarVideoUrl: undefined,
      error: undefined,
      loading: false
    });
    fallbackController.dispose();
  });

  it('loads pinned gift details without importing the popup or sticker renderer', async() => {
    const dependencies = createDependencies();
    const controller = createProfileDetailViewerController({
      gift: {
        collectibleAttributes: {
          backdrop: {center_color: 0x112233, edge_color: 0x334455, name: 'Night'},
          model: {document: {id: 'gift-model'}, name: 'Rose'},
          pattern: {name: 'Petals'}
        },
        raw: {title: 'Rose'}
      },
      kind: 'gift'
    }, dependencies);
    await controller.refresh();
    expect(controller.getSnapshot()).toMatchObject({
      giftDetails: {backdrop: 'Night', model: 'Rose', pattern: 'Petals', title: 'Rose'},
      giftUrl: 'data:image/svg+xml,gift-model',
      loading: false
    });
  });

  it('ignores late avatar results after disposal', async() => {
    let resolveUrl;
    let markDownloadStarted;
    const downloadStarted = new Promise((resolve) => markDownloadStarted = resolve);
    const dependencies = createDependencies();
    dependencies.downloadManager.downloadMediaURL = () => new Promise((resolve) => {
      resolveUrl = resolve;
      markDownloadStarted();
    });
    const controller = createProfileDetailViewerController({kind: 'avatar', peerId: 42, photo: createPhoto('photo-1')}, dependencies);
    const listener = vi.fn();
    controller.subscribe(listener);
    const refresh = controller.refresh();
    await downloadStarted;
    controller.dispose();
    resolveUrl('late-url');
    await refresh;
    expect(listener).not.toHaveBeenCalledWith(expect.objectContaining({avatarUrl: 'late-url'}));
  });

  it('loads channel and group avatar photo history via inputMessagesFilterChatPhotos and navigates it', async() => {
    const photoNew = createSizedPhoto('chat-photo-2');
    const photoOld = createSizedPhoto('chat-photo-1');
    const dependencies = createDependencies();
    dependencies.getPeer = () => ({_: 'channel', title: 'Engineering Updates'});
    dependencies.managers.appMessagesManager = {
      getHistory: vi.fn(async() => ({
        history: [200, 100]
      })),
      getMessageByPeer: vi.fn(async(_peerId, mid) => ({
        _: 'messageService',
        mid,
        action: {_: 'messageActionChatEditPhoto', photo: mid === 200 ? photoNew : photoOld}
      }))
    };

    const controller = createProfileDetailViewerController({
      kind: 'avatar',
      peerId: -100555,
      photo: photoNew,
      photoId: 'chat-photo-2'
    }, dependencies);
    await controller.refresh();

    expect(dependencies.managers.appMessagesManager.getHistory).toHaveBeenCalledWith({
      peerId: -100555,
      inputFilter: {_: 'inputMessagesFilterChatPhotos'},
      limit: 20
    });
    expect(controller.getSnapshot()).toMatchObject({
      avatarPosition: '1 of 2',
      avatarUrl: 'data:image/svg+xml,chat-photo-2:c',
      canDownload: true,
      hasNext: true,
      hasPrevious: false,
      title: 'Engineering Updates'
    });

    controller.move(1);
    await new Promise((resolve) => setTimeout(resolve));
    expect(controller.getSnapshot()).toMatchObject({
      avatarPosition: '2 of 2',
      avatarUrl: 'data:image/svg+xml,chat-photo-1:c',
      hasNext: false,
      hasPrevious: true
    });
    controller.dispose();
  });

  it('downloads the active avatar photo via downloadManager.downloadToDisc', async() => {
    const photo = createSizedPhoto('downloadable-photo');
    const dependencies = createDependencies();
    dependencies.downloadManager.downloadToDisc = vi.fn();
    dependencies.photos.set('downloadable-photo', photo);
    dependencies.managers.appPhotosManager.getUserPhotos = async() => ({photos: ['downloadable-photo']});

    const controller = createProfileDetailViewerController({
      kind: 'avatar',
      peerId: 42,
      photoId: 'downloadable-photo'
    }, dependencies);
    await controller.refresh();
    expect(controller.getSnapshot().canDownload).toBe(true);
    expect(await controller.download()).toBe(true);
    expect(dependencies.downloadManager.downloadToDisc).toHaveBeenCalledWith({
      media: photo,
      thumb: photo.sizes[2]
    });
    controller.dispose();
  });

  it('supports deleting own user photos and admin channel photos with confirmation', async() => {
    const photo1 = createSizedPhoto('self-1');
    const photo2 = createSizedPhoto('self-2');
    const dependencies = createDependencies();
    dependencies.myId = 42;
    dependencies.confirmDelete = vi.fn(async() => true);
    dependencies.photos.set('self-1', photo1);
    dependencies.photos.set('self-2', photo2);
    dependencies.managers.appPhotosManager.getUserPhotos = async() => ({photos: ['self-1', 'self-2']});
    dependencies.managers.appProfileManager.deletePhotos = vi.fn(async() => ['self-1']);

    const selfController = createProfileDetailViewerController({
      kind: 'avatar',
      peerId: 42,
      photoId: 'self-1'
    }, dependencies);
    await selfController.refresh();
    expect(selfController.getSnapshot().canDelete).toBe(true);
    expect(await selfController.deleteCurrentPhoto()).toBe(true);
    expect(dependencies.managers.appProfileManager.deletePhotos).toHaveBeenCalledWith(['self-1']);
    expect(selfController.getSnapshot()).toMatchObject({
      avatarPosition: '',
      avatarUrl: 'data:image/svg+xml,self-2:c',
      hasNext: false,
      hasPrevious: false
    });
    selfController.dispose();

    const close = vi.fn();
    const channelPhoto = createSizedPhoto('chan-1');
    const channelDeps = createDependencies();
    channelDeps.myId = 42;
    channelDeps.confirmDelete = vi.fn(async() => true);
    channelDeps.getPeer = () => ({_: 'channel', title: 'Admin Channel'});
    channelDeps.managers.appProfileManager.getFullPhoto = async() => channelPhoto;
    channelDeps.managers.appChatsManager = {
      hasRights: vi.fn(async() => true),
      editPhoto: vi.fn(async() => {})
    };
    const channelController = createProfileDetailViewerController({
      kind: 'avatar',
      onClose: close,
      peerId: -100777
    }, channelDeps);
    await channelController.refresh();
    expect(channelDeps.managers.appChatsManager.hasRights).toHaveBeenCalledWith(100777, 'change_info');
    expect(channelController.getSnapshot().canDelete).toBe(true);
    expect(await channelController.deleteCurrentPhoto()).toBe(true);
    expect(channelDeps.managers.appChatsManager.editPhoto).toHaveBeenCalledWith(100777);
    expect(close).toHaveBeenCalledTimes(1);
    channelController.dispose();

    channelDeps.managers.appChatsManager.hasRights = vi.fn(async() => false);
    const nonAdminController = createProfileDetailViewerController({
      kind: 'avatar',
      peerId: -100777
    }, channelDeps);
    await nonAdminController.refresh();
    expect(nonAdminController.getSnapshot().canDelete).toBe(false);
    expect(await nonAdminController.deleteCurrentPhoto()).toBe(false);
    nonAdminController.dispose();
  });

  it('exposes giftDocument and only marks isGiftPinned when pinned_to_top is set', async() => {
    const dependencies = createDependencies();
    const stickerDoc = {_: 'document', attributes: [], id: 'gift-tgs', mime_type: 'application/x-tgsticker', sticker: 2};
    const pinnedController = createProfileDetailViewerController({
      gift: {
        raw: {title: 'Plush Pepe'},
        saved: {pFlags: {pinned_to_top: true}},
        sticker: stickerDoc
      },
      kind: 'gift'
    }, dependencies);
    await pinnedController.refresh();
    expect(pinnedController.getSnapshot()).toMatchObject({
      giftDocument: stickerDoc,
      isGiftPinned: true,
      loading: false
    });
    pinnedController.dispose();

    const unpinnedController = createProfileDetailViewerController({
      gift: {
        raw: {title: 'Regular Gift'},
        sticker: stickerDoc
      },
      kind: 'gift'
    }, dependencies);
    await unpinnedController.refresh();
    expect(unpinnedController.getSnapshot()).toMatchObject({
      giftDocument: stickerDoc,
      isGiftPinned: false,
      loading: false
    });
    unpinnedController.dispose();
  });

  it('supports zoom, wheel zoom, double-click toggle, 90-degree rotation, and resets on navigation', async() => {
    const dependencies = createDependencies();
    const controller = createProfileDetailViewerController({
      kind: 'avatar',
      peerId: 42,
      photoId: 'photo-1'
    }, dependencies);
    await controller.refresh();

    expect(controller.getSnapshot()).toMatchObject({
      canZoomIn: true,
      canZoomOut: false,
      isZoomed: false,
      mediaTransformStyle: undefined,
      rotation: 0,
      zoom: 1
    });

    controller.zoomIn();
    controller.rotate();
    expect(controller.getSnapshot()).toMatchObject({
      canZoomOut: true,
      isZoomed: true,
      mediaTransformStyle: {transform: 'scale(1.5) rotate(90deg)'},
      rotation: 90,
      zoom: 1.5
    });

    const wheelEvent = {deltaY: -100, preventDefault: vi.fn()};
    controller.handleWheel(wheelEvent);
    expect(wheelEvent.preventDefault).toHaveBeenCalledOnce();
    expect(controller.getSnapshot().zoom).toBe(1.75);

    controller.resetZoom();
    expect(controller.getSnapshot()).toMatchObject({
      isZoomed: false,
      rotation: 90,
      zoom: 1
    });

    controller.toggleZoom();
    expect(controller.getSnapshot().zoom).toBe(2);
    controller.toggleZoom();
    expect(controller.getSnapshot().zoom).toBe(1);

    controller.handleKeydown(new KeyboardEvent('keydown', {key: '+'}));
    controller.handleKeydown(new KeyboardEvent('keydown', {key: 'r'}));
    expect(controller.getSnapshot()).toMatchObject({rotation: 180, zoom: 1.5});

    controller.move(1);
    await new Promise((resolve) => setTimeout(resolve));
    expect(controller.getSnapshot()).toMatchObject({
      isZoomed: false,
      mediaTransformStyle: undefined,
      rotation: 0,
      zoom: 1
    });
    controller.dispose();
  });

  it('formats photo dates, labels public fallback photos, and lets own non-main photos be set as main', async() => {
    const photo1 = createSizedPhoto('main-1', {date: 1700000000});
    const photo2 = createSizedPhoto('alt-2', {date: 1700086400});
    const publicPhoto = createSizedPhoto('public-3', {date: 1700172800});
    const dependencies = createDependencies();
    dependencies.myId = 42;
    dependencies.photos.set('main-1', photo1);
    dependencies.photos.set('alt-2', photo2);
    dependencies.photos.set('public-3', publicPhoto);
    dependencies.managers.appPhotosManager.getUserPhotos = async() => ({
      photos: ['main-1', 'alt-2', 'public-3']
    });
    dependencies.managers.appProfileManager.updateProfilePhoto = vi.fn(async() => {});

    const controller = createProfileDetailViewerController({
      fallbackPhotoId: 'public-3',
      kind: 'avatar',
      peerId: 42,
      photoId: 'main-1'
    }, dependencies);
    await controller.refresh();

    expect(controller.getSnapshot().avatarDate).toEqual(expect.any(String));
    expect(controller.getSnapshot().avatarDate.length).toBeGreaterThan(0);
    expect(controller.getSnapshot()).toMatchObject({
      avatarPosition: '1 of 2',
      canSetAsMain: false,
      isPublicPhoto: false
    });

    controller.move(1);
    await new Promise((resolve) => setTimeout(resolve));
    expect(controller.getSnapshot()).toMatchObject({
      avatarPosition: '2 of 2',
      canSetAsMain: true,
      isPublicPhoto: false
    });

    expect(await controller.setAsMainPhoto()).toBe(true);
    expect(dependencies.managers.appProfileManager.updateProfilePhoto).toHaveBeenCalledWith('alt-2');
    expect(controller.getSnapshot()).toMatchObject({
      avatarPosition: '1 of 2',
      canSetAsMain: false,
      hasNext: true,
      hasPrevious: false,
      settingMain: false
    });

    controller.move(2);
    await new Promise((resolve) => setTimeout(resolve));
    expect(controller.getSnapshot()).toMatchObject({
      avatarPosition: '',
      canSetAsMain: false,
      isPublicPhoto: true
    });
    controller.dispose();
  });
});
