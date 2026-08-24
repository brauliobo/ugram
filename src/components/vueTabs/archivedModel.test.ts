import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, type REAL_FOLDER_ID} from '@appManagers/constants';
import {createArchivedController, type ArchivedBridge} from '@components/vueTabs/archivedModel';

describe('archivedModel', () => {
  it('activates the archive list and restores the previous folder exactly once', async() => {
    const active: number[] = [];
    let cleared = 0;
    let destroyed = 0;
    const bridge: ArchivedBridge = {
      getCurrentFilterId: () => FOLDER_ID_ALL as REAL_FOLDER_ID,
      createDialogList: async() => ({
        scrollable: {container: document.createElement('div'), attachBorderListeners: () => {}},
        clear: () => cleared++,
        destroy: () => destroyed++
      }),
      setActiveFilter: async(filterId) => {
        active.push(filterId);
      },
      mountStoriesList: async() => ({element: document.createElement('div'), destroy: () => {}}),
      createMenu: async() => ({element: document.createElement('div')})
    };
    const controller = createArchivedController({
      filterId: FOLDER_ID_ARCHIVE,
      previousFilterId: FOLDER_ID_ALL as REAL_FOLDER_ID,
      bridge
    });

    await controller.open();
    expect(active).toEqual([FOLDER_ID_ARCHIVE]);
    expect(cleared).toBe(1);
    await controller.dispose();
    await controller.dispose();
    expect(active).toEqual([FOLDER_ID_ARCHIVE, FOLDER_ID_ALL]);
    expect(destroyed).toBe(1);
  });
});
