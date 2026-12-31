vi.mock('@lib/apiManagerProxy', () => ({default: {getPeer: vi.fn()}}));
import {
  createQuickSwitcherController,
  fuzzyScore,
  QUICK_SWITCHER_KINDS
} from '@components/popups/quickSwitcher/quickSwitcherController';
import {mockBackend} from '@/tests/helpers/mockBackend';

describe('quickSwitcherController', () => {
  it('scores exact, prefix, word-boundary, and subsequence matches in descending priority', () => {
    expect(fuzzyScore('work', 'Work')).toBeGreaterThan(fuzzyScore('work', 'Work Chat'));
    expect(fuzzyScore('work', 'Work Chat')).toBeGreaterThan(fuzzyScore('work', 'Team Work'));
    expect(fuzzyScore('work', 'Team Work')).toBeGreaterThan(fuzzyScore('work', 'Network'));
    expect(fuzzyScore('wrk', 'Work')).toBeGreaterThan(0);
    expect(fuzzyScore('xyz', 'Work')).toBe(0);
  });

  it('aggregates saved messages, dialogs, folders, and quick actions with fuzzy search', async() => {
    const foldersSource = {
      getSnapshot: () => ({
        folderItems: [
          {id: 0, filter: {title: {text: 'All Chats'}}, chatsCount: 12},
          {id: 2, filter: {title: {text: 'Engineering'}}, chatsCount: 4}
        ]
      })
    };
    const managers = ((__m) => { mockBackend({dialogs: {...__m.dialogsStorage}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}}); return __m; })({
      dialogsStorage: {
        getDialogs: vi.fn().mockResolvedValue({
          dialogs: [
            {peerId: 101, unread_count: 2, pFlags: {pinned: true}},
            {peerId: 202, unread_count: 0, pFlags: {}}
          ]
        })
      },
      appPeersManager: {
        getPeer: vi.fn(async(peerId) => (
          peerId === 101 ?
            {_: 'user', first_name: 'Alice', last_name: 'Cooper', username: 'alice'} :
            {_: 'channel', title: 'Design Guild', username: 'designguild'}
        )),
        getPeerUsername: vi.fn(async(peerId) => (peerId === 101 ? 'alice' : 'designguild'))
      }
    });

    const controller = createQuickSwitcherController({
      managers,
      foldersSource,
      myId: 999
    });

    await controller.load();
    const initial = controller.getSnapshot();
    expect(initial.loading).toBe(false);
    expect(initial.items.some((item) => item.kind === QUICK_SWITCHER_KINDS.SAVED)).toBe(true);
    expect(initial.items.some((item) => item.peerId === 101 && item.title === 'Alice Cooper')).toBe(true);
    expect(initial.items.some((item) => item.peerId === 202 && item.title === 'Design Guild')).toBe(true);
    expect(initial.items.some((item) => item.kind === QUICK_SWITCHER_KINDS.FOLDER && item.title === 'Engineering')).toBe(true);
    expect(initial.items.some((item) => item.actionId === 'downloads')).toBe(true);
    expect(managers.appPeersManager.getPeer).toHaveBeenCalledWith(101);
    expect(managers.appPeersManager.getPeer).toHaveBeenCalledWith(202);

    controller.setQuery('eng');
    expect(controller.getSnapshot().items[0]).toMatchObject({
      kind: QUICK_SWITCHER_KINDS.FOLDER,
      title: 'Engineering',
      shortcut: 'Alt+2'
    });

    controller.setQuery('down');
    expect(controller.getSnapshot().items[0]).toMatchObject({
      kind: QUICK_SWITCHER_KINDS.ACTION,
      actionId: 'downloads'
    });

    controller.setQuery('saved');
    expect(controller.getSnapshot().items[0]).toMatchObject({
      kind: QUICK_SWITCHER_KINDS.SAVED,
      peerId: 999
    });

    controller.dispose();
  });

  it('prefers synchronous getPeer cache before falling back to appPeersManager.getPeer', async() => {
    const getPeer = vi.fn((peerId) => (peerId === 303 ? {_: 'channel', title: 'Cached Channel', username: 'cached'} : undefined));
    const managers = ((__m) => { mockBackend({dialogs: {...__m.dialogsStorage}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}}); return __m; })({
      dialogsStorage: {
        getDialogs: vi.fn().mockResolvedValue({
          dialogs: [{peerId: 303, unread_count: 0, pFlags: {}}]
        })
      },
      appPeersManager: {
        getPeer: vi.fn(),
        getPeerUsername: vi.fn(() => 'cached')
      }
    });
    const controller = createQuickSwitcherController({managers, getPeer});
    await controller.load();
    expect(getPeer).toHaveBeenCalledWith(303);
    expect(managers.appPeersManager.getPeer).not.toHaveBeenCalled();
    expect(controller.getSnapshot().items[0]).toMatchObject({
      peerId: 303,
      title: 'Cached Channel',
      handle: '@cached'
    });
    controller.dispose();
  });

  it('supports Up/Down/Enter/Escape keyboard navigation and invokes selection callbacks', () => {
    const onSelectPeer = vi.fn();
    const onSelectFolder = vi.fn();
    const onRunAction = vi.fn();
    const onClose = vi.fn();

    const controller = createQuickSwitcherController({
      myId: 1,
      dialogs: [{peerId: 42, title: 'Project Alpha', pinned: true}],
      foldersSource: {
        getSnapshot: () => ({
          folderItems: [{id: 5, filter: {title: 'Unread'}, chatsCount: 3}]
        })
      },
      onSelectPeer,
      onSelectFolder,
      onRunAction,
      onClose
    });

    expect(controller.getSnapshot().selectedIndex).toBe(0);

    const preventDefault = vi.fn();
    controller.handleKeyDown({key: 'ArrowDown', preventDefault});
    expect(preventDefault).toHaveBeenCalled();
    expect(controller.getSnapshot().selectedIndex).toBe(1);

    controller.handleKeyDown({key: 'ArrowUp', preventDefault});
    expect(controller.getSnapshot().selectedIndex).toBe(0);

    controller.handleKeyDown({key: 'Enter', preventDefault});
    expect(onSelectPeer).toHaveBeenCalledWith(1, expect.objectContaining({kind: QUICK_SWITCHER_KINDS.SAVED}));
    expect(onClose).toHaveBeenCalledTimes(1);

    controller.setQuery('export');
    controller.handleKeyDown({key: 'Enter', preventDefault});
    expect(onRunAction).toHaveBeenCalledWith('export_data', expect.objectContaining({actionId: 'export_data'}));

    controller.handleKeyDown({key: 'Escape', preventDefault});
    expect(onClose).toHaveBeenCalledTimes(3);

    controller.dispose();
  });
});
