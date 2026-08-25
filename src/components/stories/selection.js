import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import {toastNew} from '@components/toast';
import confirmationPopup from '@components/confirmationPopup';

export function toastStoryPinnedToProfile(managers, peerId, pin) {
  if(peerId.isUser())
    return toastNew({langPackKey: pin ? 'StoryPinnedToProfile' : 'StoryArchivedFromProfile'});
  return managers.appChatsManager.isBroadcast(peerId.toChatId()).then(isBroadcast => toastNew({
    langPackKey: isBroadcast ? (pin ? 'StoryPinnedToChannel' : 'StoryArchivedFromChannel') : (pin ? 'StoryPinnedToGroup' : 'StoryArchivedFromGroup')
  }));
}

export class StoriesSelection {
  constructor(options) {
    this.managers = options.managers;
    this.mainContainer = options.container;
    this.isStoriesArchive = options.isArchive;
    this.forPicker = options.forPicker;
    this.selectedMids = new Map();
    this.isSelecting = false;
    this.count = 0;
    this.cantPin = true;
    this.cantDelete = true;
    this.listenerSetter = options.listenerSetter;
    if(!IS_TOUCH_SUPPORTED)
      this.mainContainer?.addEventListener('contextmenu', event => this.onContextMenu(event));
  }

  getSelectedStoriesPeerId() {
    return this.selectedMids.keys().next().value;
  }

  isMidSelected(peerId, mid) {
    return !!this.selectedMids.get(peerId)?.has(mid);
  }

  toggleMid(peerId, mid) {
    let mids = this.selectedMids.get(peerId);
    if(!mids)
      this.selectedMids.set(peerId, mids = new Set());
    if(mids.has(mid))
      mids.delete(mid);
    else
      mids.add(mid);
    if(!mids.size)
      this.selectedMids.delete(peerId);
    this.count = [...this.selectedMids.values()].reduce((total, values) => total + values.size, 0);
    this.isSelecting = this.count > 0;
    void this.updateContainer(true);
    return true;
  }

  toggleByElement(element) {
    return this.toggleMid(element.dataset.peerId.toPeerId(), +element.dataset.mid);
  }

  toggleSelection(toggleCheckboxes = true, forceSelection = false) {
    this.isSelecting = forceSelection || !this.isSelecting;
    this.mainContainer?.classList.toggle('is-selecting', this.isSelecting);
    if(toggleCheckboxes)
      this.mainContainer?.querySelectorAll('.search-super-item').forEach(element => element.classList.toggle('is-selecting', this.isSelecting));
    return this.isSelecting;
  }

  cancelSelection() {
    this.selectedMids.clear();
    this.count = 0;
    this.isSelecting = false;
    this.mainContainer?.classList.remove('is-selecting');
  }

  async updateContainer(forceSelection = false) {
    const peerId = this.getSelectedStoriesPeerId();
    const ids = this.getSelectedStoryIds(peerId);
    if(!peerId || (!ids.length && !forceSelection))
      return;
    const result = await this.managers.appStoriesManager.cantPinDeleteStories(peerId, ids);
    this.cantPin = result.cantPin;
    this.cantDelete = result.cantDelete;
  }

  async onDeleteStoriesClick(ids, peerId) {
    peerId ||= this.getSelectedStoriesPeerId();
    ids ||= this.getSelectedStoryIds(peerId);
    await confirmationPopup({
      titleLangKey: ids.length === 1 ? 'DeleteStoryTitle' : 'DeleteStoriesTitle',
      descriptionLangKey: ids.length === 1 ? 'DeleteStorySubtitle' : 'DeleteStoriesSubtitle',
      descriptionLangArgs: [ids.length],
      button: {langKey: 'Delete', isDanger: true}
    });
    this.cancelSelection();
    return this.managers.appStoriesManager.deleteStories(peerId, ids);
  }

  onPinStoriesClick(ids, pin, peerId) {
    peerId ||= this.getSelectedStoriesPeerId();
    ids ||= this.getSelectedStoryIds(peerId);
    const result = this.managers.appStoriesManager.togglePinned(peerId, ids, pin);
    this.cancelSelection();
    return result.then(() => ids.length === 1 ? toastStoryPinnedToProfile(this.managers, peerId, pin) : undefined);
  }

  onPinStoriesToTopClick(ids, pin = true, peerId) {
    peerId ||= this.getSelectedStoriesPeerId();
    ids ||= this.getSelectedStoryIds(peerId);
    const result = this.managers.appStoriesManager.togglePinnedToTop(peerId, ids, pin);
    this.cancelSelection();
    return result.catch(error => {
      if(error.type === 'STORY_ID_TOO_MANY')
        toastNew({langPackKey: 'StoriesPinLimit', langPackArguments: [+error.message]});
      throw error;
    });
  }

  getSelectedStoryIds(peerId) {
    return [...(this.selectedMids.get(peerId) || [])];
  }

  onContextMenu() {}
}
