import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import {createStoriesProfileController} from '@components/stories/storiesProfileModel';
import {StoriesSelection} from '@components/stories/selection';
import {createVuePopup} from './vuePopupLifecycle';
import ChooseStoryPopup from './ChooseStoryPopup.vue';

export default class PopupChooseStory {
  constructor(options = {}) {
    this.options = options;
    this.originalIds = new Set();
    this.finished = false;
    this.cleaned = false;
    this.storyController = createStoriesProfileController({
      peerId: options.peerId,
      archive: true
    });
    this.selection = new StoriesSelection({
      managers: rootScope.managers,
      isArchive: true,
      forPicker: true
    });
    this.selection.toggleSelection(false, true);
    this.unsubscribeStories = this.storyController.subscribe((snapshot) => {
      for(const story of snapshot.items) {
        if(story._ === 'storyItem' && story.albums?.includes(options.albumId) && !this.originalIds.has(story.id)) {
          this.originalIds.add(story.id);
          if(!this.selection.isMidSelected(options.peerId, story.id))
            this.selection.toggleMid(options.peerId, story.id);
        }
      }
      this.updateProps();
    });
    this.popup = createVuePopup({
      className: 'popup-choose-story',
      closable: true,
      layoutComponent: ChooseStoryPopup,
      layoutProps: this.getLayoutProps(),
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'choose-story-popup'
    });
    this.popup.addEventListener('close', () => {
      this.cleanup();
      if(!this.finished)
        this.finish(null);
    });
  }

  cleanup() {
    if(this.cleaned)
      return;
    this.cleaned = true;
    this.unsubscribeStories?.();
    this.storyController.dispose();
    this.selection.cancelSelection();
  }

  getResult() {
    const current = new Set(this.selection.getSelectedStoryIds(this.options.peerId));
    const added = [...current].filter((id) => !this.originalIds.has(id));
    const removed = [...this.originalIds].filter((id) => !current.has(id));
    return {added, removed};
  }

  updateProps() {
    this.popup?.setLayoutProps(this.getLayoutProps());
  }

  getLayoutProps() {
    const result = this.getResult();
    return {
      storyController: this.storyController,
      selection: this.selection,
      canConfirm: result.added.length > 0 || result.removed.length > 0,
      onSelectionChange: () => this.updateProps(),
      onConfirm: () => this.finish(this.getResult()),
      onCancel: () => this.cancel()
    };
  }

  finish(result) {
    if(this.finished)
      return;
    this.finished = true;
    this.popup.dispatchEvent('finish', result);
    this.popup.hide();
  }

  cancel() {
    this.finish(null);
  }

  show() {
    this.popup.show();
    return this;
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  hide() {
    this.popup.hide();
  }

  forceHide() {
    this.popup.forceHide();
  }

  destroy() {
    this.cleanup();
    this.popup.destroy();
  }
}
