import EmoticonsSearchController from '@components/emoticonsDropdown/emoticonsSearchController';

const deferred = () => {
  let resolve;
  const promise = new Promise((done) => resolve = done);
  return {promise, resolve};
};

function createController(overrides = {}) {
  const categoriesContainer = {name: 'categories'};
  return {
    categoriesContainer,
    controller: new EmoticonsSearchController({
      categoriesContainer,
      processSearchResult: ({data, grouping, searching}) => data && (searching || grouping) ? data : undefined,
      searchFetcher: (query) => ({element: {query}}),
      ...overrides
    })
  };
}

describe('EmoticonsSearchController', () => {
  it('tracks focus, query, group and the default categories without a framework lifecycle', async() => {
    const group = {title: 'Animals'};
    const {categoriesContainer, controller} = createController({
      groupFetcher: () => ({element: {group: true}})
    });

    await controller.start();
    expect(controller.getSnapshot().rendered.element).toBe(categoriesContainer);
    expect(controller.getSnapshot().renderedRevision).toBe(0);
    controller.setFocused(true);
    await controller.setGroup(group);
    expect(controller.getSnapshot()).toMatchObject({focused: true, group, searching: false});
    await controller.setQuery('  cat  ');
    expect(controller.getSnapshot()).toMatchObject({group: undefined, query: 'cat', searching: true});
  });

  it('keeps the newest async result and cleans a stale rendered result', async() => {
    const first = deferred();
    const second = deferred();
    const staleCleanup = vi.fn();
    const {controller} = createController({
      searchFetcher: (query) => query === 'first' ? first.promise : second.promise
    });

    const firstRefresh = controller.setQuery('first');
    const secondRefresh = controller.setQuery('second');
    second.resolve({element: {query: 'second'}});
    await secondRefresh;
    first.resolve({cleanup: staleCleanup, element: {query: 'first'}});
    await firstRefresh;

    expect(controller.getSnapshot().rendered.element).toEqual({query: 'second'});
    expect(staleCleanup).toHaveBeenCalledOnce();
  });

  it('cleans replaced and active search renderers exactly once', async() => {
    const firstCleanup = vi.fn();
    const secondCleanup = vi.fn();
    const {controller} = createController({
      searchFetcher: (query) => ({
        cleanup: query === 'one' ? firstCleanup : secondCleanup,
        element: {query}
      })
    });

    await controller.setQuery('one');
    await controller.setQuery('two');
    expect(firstCleanup).toHaveBeenCalledOnce();
    controller.destroy();
    expect(secondCleanup).toHaveBeenCalledOnce();
  });
});
