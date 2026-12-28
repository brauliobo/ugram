export default class EmoticonsSearchController {
  constructor(options) {
    this.options = options;
    this.subscribers = new Set();
    this.requestId = 0;
    this.snapshot = {
      debounced: false,
      focused: false,
      group: undefined,
      loading: false,
      query: '',
      rendered: {element: options.categoriesContainer},
      renderedRevision: 0,
      searching: false
    };
  }

  getSnapshot() {
    return this.snapshot;
  }

  subscribe(listener) {
    this.subscribers.add(listener);
    return () => this.subscribers.delete(listener);
  }

  update(patch) {
    this.snapshot = {...this.snapshot, ...patch};
    for(const listener of this.subscribers) listener(this.snapshot);
  }

  setFocused(focused) {
    this.update({focused});
  }

  setDebounced(debounced) {
    this.update({debounced});
  }

  setQuery(query) {
    query = query.trim();
    this.update({
      group: query ? undefined : this.snapshot.group,
      query,
      searching: !!query
    });
    return this.refresh();
  }

  setGroup(group) {
    this.update({group});
    return this.refresh();
  }

  start() {
    return this.refresh();
  }

  async refresh() {
    const requestId = ++this.requestId;
    const {group, query, searching} = this.snapshot;
    const grouping = !!group;
    const fetcher = grouping ? this.options.groupFetcher : this.options.searchFetcher;
    this.update({loading: searching && !this.options.searchNoLoader});

    let data;
    try {
      data = await fetcher(grouping ? group : query);
    } catch(err) {
      if(requestId !== this.requestId) return;
      data = undefined;
    }

    const result = await this.options.processSearchResult({data, grouping, searching});
    const rendered = this.normalizeRendered(result);
    if(requestId !== this.requestId) {
      rendered.cleanup?.();
      return;
    }

    const previous = this.snapshot.rendered;
    const elementChanged = previous?.element !== rendered?.element;
    this.update({
      loading: false,
      rendered,
      renderedRevision: elementChanged ? this.snapshot.renderedRevision + 1 : this.snapshot.renderedRevision
    });
    if(previous !== rendered) previous.cleanup?.();
  }

  normalizeRendered(rendered) {
    if(!rendered) return {element: this.options.categoriesContainer};
    if(rendered.element) return rendered;
    return {element: rendered};
  }

  destroy() {
    ++this.requestId;
    this.snapshot.rendered.cleanup?.();
    this.subscribers.clear();
  }
}
