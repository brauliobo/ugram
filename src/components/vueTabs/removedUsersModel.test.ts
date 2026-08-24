import {createRemovedUsersController} from '@components/vueTabs/removedUsersModel';

describe('removedUsersModel', () => {
  it('loads a source, exposes permissions, and disposes the selector', async() => {
    const container = document.createElement('div');
    const selectorContainer = document.createElement('div');
    const destroy = vi.fn();
    const source = {
      canChangePermissions: true,
      caption: 'Community.RemovedUsersInfo',
      createSelector: () => ({
        selector: {
          container: selectorContainer,
          scrollable: {container: selectorContainer},
          destroy
        },
        loadPromise: Promise.resolve()
      }),
      openAddParticipant: vi.fn(),
      attachSelectorBehavior: vi.fn()
    } as any;
    const tab = {
      container,
      content: container,
      middleware: () => true,
      managers: {},
      slider: {},
      header: document.createElement('div'),
      close: () => true,
      setConfirmationGuard: () => {}
    } as any;
    const controller = createRemovedUsersController({
      tab,
      payload: {chatId: 10},
      sourceFactories: {chat: async() => source, community: async() => source}
    });
    await controller.start();
    expect(controller.getSnapshot()).toMatchObject({isReady: true, canChangePermissions: true});
    controller.openAddParticipant();
    expect(source.openAddParticipant).toHaveBeenCalledOnce();
    controller.dispose();
    expect(destroy).toHaveBeenCalledOnce();
  });
});
