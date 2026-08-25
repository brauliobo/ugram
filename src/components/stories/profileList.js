import {mountVueRegion, VueRegionMode} from '@/vue';
import StoriesProfileGrid from '@components/stories/StoriesProfileGrid.vue';
import {createStoriesProfileController} from '@components/stories/storiesProfileModel';
import {StoriesSelection} from '@components/stories/selection';
import {AppMyStoriesTab} from '@components/solidJsTabs/tabs';
import rootScope from '@lib/rootScope';

export function profileStoriesButtonMenu(props) {
  return [{
    icon: 'archive',
    text: 'MyStories.ShowArchive',
    onClick: () => props.slider.createTab(AppMyStoriesTab).open({...AppMyStoriesTab.getInitArgs(), isArchive: true, chatId: props.peerId.isAnyChat?.() ? props.peerId.toChatId() : undefined}),
    verify: () => Promise.resolve(props.verify?.() !== false && !props.isArchive && (props.canEdit ? props.canEdit() : true))
  }];
}

export function StoriesProfileList(props) {
  const controller = createStoriesProfileController({
    peerId: props.peerId,
    archive: props.archive,
    openStory: payload => props.onStory?.(payload)
  });
  const selection = props.withSelection ? new StoriesSelection({
    container: props.scrollable.container,
    managers: rootScope.managers,
    listenerSetter: props.listenerSetter,
    isArchive: props.archive,
    forPicker: props.forPicker
  }) : undefined;
  const state = {};
  Object.defineProperties(state, {
    peer: {get: () => controller.getSnapshot().items.length ? {stories: controller.getSnapshot().items} : undefined},
    albumId: {get: () => undefined},
    ready: {get: () => controller.getSnapshot().isReady}
  });
  const actions = {
    load: () => controller.start(),
    set: () => undefined,
    setAlbum: () => undefined,
    stop: () => controller.dispose()
  };
  const render = document.createElement('div');
  render.className = 'search-super-content-container search-super-content-stories';
  const mount = mountVueRegion({
    component: StoriesProfileGrid,
    mode: VueRegionMode.PURE_VAPOR,
    target: render,
    props: {
      controller,
      selection,
      onReady: props.onReady
    }
  });
  const countUnsubscribe = controller.subscribe(snapshot => props.onCountChange?.(snapshot.count || 0));
  if(props.selectionMount)
    props.selectionMount.classList.add('is-selecting');
  render.destroy = () => {
    countUnsubscribe();
    mount.unmount();
    selection?.cancelSelection();
    controller.dispose();
    render.remove();
  };
  return {
    render,
    state,
    actions,
    selection,
    setAlbum: actions.setAlbum
  };
}
