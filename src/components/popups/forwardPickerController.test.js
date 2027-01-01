import {createForwardPickerController} from '@components/popups/forwardPickerController';
import {mockBackend} from '@/tests/helpers/mockBackend';

const peers = new Map([
  [1, {_ : 'user', first_name: 'Saved'}],
  [-2, {_ : 'channel', pFlags: {forum: true}, title: 'Design Forum'}]
]);

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getPeer: (peerId) => peers.get(peerId),
    isBotforum: () => false,
    isForum: (peerId) => peerId === -2
  }
}));

function createManagers() {
  const m = {
    appPeersManager: {
      get: async(peerId) => peers.get(peerId),
      peek: (peerId) => peers.get(peerId)
    },
    dialogsStorage: {
      getDialogs: async() => ({dialogs: [{id: 11, title: 'Announcements'}, {id: 12, title: 'Questions'}]})
    },
    monoforumDialogsStorage: {
      getDialogs: async() => ({dialogs: []})
    }
  };
  mockBackend({
    peers: m.appPeersManager,
    dialogs: {
      getDialogs: m.dialogsStorage.getDialogs,
      getMonoforumDialogs: m.monoforumDialogsStorage.getDialogs
    }
  });
  return m;
}

describe('forward picker controller', () => {
  it('opens a forum topic chooser instead of selecting the group shell', async() => {
    const controller = createForwardPickerController({
      customLoader: async() => ({isEnd: true, result: [1, -2]}),
      managers: createManagers(),
      peerTypes: ['custom'],
      useTopics: true
    });

    await controller.loadMore();
    expect(controller.getSnapshot().rows.map((row) => row.title)).toEqual(['Saved', 'Design Forum']);
    await controller.activatePeer(-2);
    expect(controller.getSnapshot().mode).toBe('topics');
    expect(controller.getSnapshot().topics).toHaveLength(2);
    controller.activateTopic(controller.getSnapshot().topics[1]);
    expect(controller.getSelected()).toEqual([{key: '-2_12', peerId: -2, threadId: 12}]);
    controller.destroy();
  });

  it('keeps multi-select explicit until the caller submits', async() => {
    const controller = createForwardPickerController({
      customLoader: async() => ({isEnd: true, result: [1]}),
      managers: createManagers(),
      peerTypes: ['custom'],
      useTopics: false
    });

    await controller.loadMore();
    await controller.activatePeer(1);
    expect(controller.getSnapshot().selected).toHaveLength(1);
    expect(controller.getSnapshot().mode).toBe('recipients');
    controller.toggle({key: '1', peerId: 1});
    expect(controller.getSnapshot().selected).toEqual([]);
    controller.destroy();
  });
});
