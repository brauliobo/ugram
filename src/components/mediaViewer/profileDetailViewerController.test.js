import {beforeEach, describe, expect, it, vi} from 'vitest';

vi.mock('@lib/appDownloadManager', () => ({default: {downloadMediaURL: vi.fn()}}));
vi.mock('@lib/apiManagerProxy', () => ({default: {getPeer: vi.fn()}}));
vi.mock('@lib/rootScope', () => ({default: {managers: {}}}));
import {createProfileDetailViewerController} from './profileDetailViewerController';

function createPhoto(id, date = 100) {
  return {_: 'photo', date, id, sizes: []};
}

function createDependencies() {
  const photos = new Map([
    ['photo-1', createPhoto('photo-1', 100)],
    ['photo-2', createPhoto('photo-2', 200)]
  ]);
  return {
    downloadManager: {
      downloadMediaURL: vi.fn(async({media}) => `data:image/svg+xml,${media.id}`)
    },
    getPeer: () => ({first_name: 'Selma', last_name: 'Santos'}),
    managers: {
      appPhotosManager: {
        getPhoto: (id) => photos.get(id),
        getUserPhotos: async() => ({photos: ['photo-1', 'photo-2']})
      },
      appProfileManager: {getFullPhoto: async() => photos.get('photo-1')}
    },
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
});
