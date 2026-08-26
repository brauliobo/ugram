vi.mock('@components/communities/communityDialog', () => ({
  attachCommunityChildBadge: vi.fn()
}));
vi.mock('@components/deferredSortedVirtualList', () => ({
  createDeferredSortedVirtualList: vi.fn()
}));
vi.mock('@lib/rootScope', () => ({
  default: {myId: 0}
}));

import SortedDialogList from '@components/sortedDialogList';

function createList() {
  const list = Object.create(SortedDialogList.prototype);
  list.createItemForKey = vi.fn().mockResolvedValue({id: 'dialog', index: 1});
  list.getIndexForKey = vi.fn().mockResolvedValue(2);
  list.virtualList = {
    addItems: vi.fn(),
    updateItem: vi.fn()
  };
  return list;
}

function deferredValue() {
  let resolve;
  const promise = new Promise((resolver) => resolve = resolver);
  return {promise, resolve};
}

describe('SortedDialogList asynchronous updates', () => {
  it('adds an item when no completion callback is supplied', async() => {
    const list = createList();

    await list.add('dialog');

    expect(list.virtualList.addItems).toHaveBeenCalledWith([{id: 'dialog', index: 1}]);
  });

  it('does not add an item after its completion callback is invalidated', async() => {
    const list = createList();

    await list.add('dialog', () => false);

    expect(list.virtualList.addItems).not.toHaveBeenCalled();
  });

  it('uses the default completion callback after an asynchronous add', async() => {
    const list = createList();
    const loaded = deferredValue();
    const item = {id: 'dialog', index: 1};
    list.createItemForKey.mockReturnValueOnce(loaded.promise);

    const addPromise = list.add('dialog', undefined);
    await Promise.resolve();
    expect(list.virtualList.addItems).not.toHaveBeenCalled();

    loaded.resolve(item);
    await expect(addPromise).resolves.toBeUndefined();
    expect(list.virtualList.addItems).toHaveBeenCalledWith([item]);
  });

  it('updates an item when no completion callback is supplied', async() => {
    const list = createList();

    await list.update('dialog');

    expect(list.virtualList.updateItem).toHaveBeenCalledWith('dialog', 2);
  });

  it('does not update an item after its completion callback is invalidated', async() => {
    const list = createList();

    await list.update('dialog', () => false);

    expect(list.virtualList.updateItem).not.toHaveBeenCalled();
  });

  it('uses the default completion callback after an asynchronous update', async() => {
    const list = createList();
    const loaded = deferredValue();
    list.getIndexForKey.mockReturnValueOnce(loaded.promise);

    const updatePromise = list.update('dialog', undefined);
    await Promise.resolve();
    expect(list.virtualList.updateItem).not.toHaveBeenCalled();

    loaded.resolve(2);
    await expect(updatePromise).resolves.toBeUndefined();
    expect(list.virtualList.updateItem).toHaveBeenCalledWith('dialog', 2);
  });
});
