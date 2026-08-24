var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import { toastNew } from '@components/toast';
import confirmationPopup from '@components/confirmationPopup';
import { AppSelection } from '@components/chat/selection';
import { createSignal } from 'solid-js';
export function toastStoryPinnedToProfile(managers, peerId, pin) {
    if (peerId.isUser()) {
        return toastNew({ langPackKey: pin ? 'StoryPinnedToProfile' : 'StoryArchivedFromProfile' });
    }
    else {
        managers.appChatsManager.isBroadcast(peerId.toChatId()).then((isBroadcast) => {
            let key;
            if (isBroadcast) {
                key = pin ? 'StoryPinnedToChannel' : 'StoryArchivedFromChannel';
            }
            else {
                key = pin ? 'StoryPinnedToGroup' : 'StoryArchivedFromGroup';
            }
            toastNew({ langPackKey: key });
        });
    }
}
export class StoriesSelection extends AppSelection {
    constructor(options) {
        super({
            managers: options.managers,
            verifyTarget: (e, target) => !!target && this.isSelecting,
            getElementFromTarget: (target) => {
                let el = target;
                while (el && !el.classList.contains('search-super-item')) {
                    el = el.parentElement;
                }
                return el;
            },
            targetLookupClassName: 'search-super-item',
            lookupBetweenParentClassName: 'tabs-tab',
            lookupBetweenElementsQuery: '.search-super-item'
        });
        this.toggleByElement = (element) => {
            const mid = +element.dataset.mid;
            const peerId = element.dataset.peerId.toPeerId();
            if (!this.toggleMid(peerId, mid)) {
                return;
            }
            this.updateElementSelection(element, this.isMidSelected(peerId, mid));
        };
        this.onDeleteStoriesClick = (ids, peerId) => __awaiter(this, void 0, void 0, function* () {
            peerId !== null && peerId !== void 0 ? peerId : (peerId = this.getSelectedStoriesPeerId());
            ids || (ids = [...this.selectedMids.get(peerId)]);
            yield confirmationPopup({
                titleLangKey: ids.length === 1 ? 'DeleteStoryTitle' : 'DeleteStoriesTitle',
                descriptionLangKey: ids.length === 1 ? 'DeleteStorySubtitle' : 'DeleteStoriesSubtitle',
                descriptionLangArgs: [ids.length],
                button: {
                    langKey: 'Delete',
                    isDanger: true
                }
            });
            this.cancelSelection();
            this.managers.appStoriesManager.deleteStories(peerId, ids);
        });
        this.onPinStoriesClick = (ids, pin, peerId) => {
            peerId !== null && peerId !== void 0 ? peerId : (peerId = this.getSelectedStoriesPeerId());
            ids || (ids = [...this.selectedMids.get(peerId)]);
            const promise = this.managers.appStoriesManager.togglePinned(peerId, ids, pin);
            this.cancelSelection();
            promise.then(() => __awaiter(this, void 0, void 0, function* () {
                if (ids.length === 1) {
                    toastStoryPinnedToProfile(this.managers, peerId, pin);
                }
                else {
                    let key;
                    if (peerId.isUser()) {
                        key = pin ? 'StorySavedTitle' : 'StoryArchived';
                    }
                    else {
                        const isBroadcast = yield this.managers.appChatsManager.isBroadcast(peerId.toChatId());
                        if (isBroadcast) {
                            key = pin ? 'StorySavedChannelTitle' : 'StoryChannelArchived';
                        }
                        else {
                            key = pin ? 'StorySavedGroupTitle' : 'StoryGroupArchived';
                        }
                    }
                    toastNew({ langPackKey: key, langPackArguments: [ids.length] });
                }
            }));
        };
        this.onPinStoriesToTopClick = (ids, pin = true, peerId) => {
            peerId !== null && peerId !== void 0 ? peerId : (peerId = this.getSelectedStoriesPeerId());
            ids || (ids = [...this.selectedMids.get(peerId)]);
            const promise = this.managers.appStoriesManager.togglePinnedToTop(peerId, ids, pin);
            this.cancelSelection();
            promise.catch((err) => {
                if (err.type === 'STORY_ID_TOO_MANY') {
                    toastNew({ langPackKey: 'StoriesPinLimit', langPackArguments: [+err.message] });
                }
            });
        };
        this.onToggleSelection = (forwards, animate) => {
            this._setSelecting(forwards);
            this.mainContainer.classList.toggle('is-selecting', forwards);
            if (!forwards) {
                this.selectedText = undefined;
            }
        };
        this.isStoriesArchive = options.isArchive;
        this.forPicker = options.forPicker;
        this.mainContainer = options.container;
        const [selecting, setSelecting] = createSignal(false);
        const [count, setCount] = createSignal(0);
        const [cantPin, setCantPin] = createSignal(true);
        const [cantDelete, setCantDelete] = createSignal(true);
        this.selecting = selecting;
        this._setSelecting = setSelecting;
        this.count = count;
        this._setCount = setCount;
        this.cantPin = cantPin;
        this._setCantPin = setCantPin;
        this.cantDelete = cantDelete;
        this._setCantDelete = setCantDelete;
        !IS_TOUCH_SUPPORTED && this.attachListeners(options.container, options.listenerSetter);
    }
    getSelectedStoriesPeerId() {
        return [...this.selectedMids.keys()][0];
    }
    updateContainer() {
        return __awaiter(this, arguments, void 0, function* (forceSelection = false) {
            const size = this.selectedMids.size;
            if (!size && !forceSelection)
                return;
            const peerId = this.selectedMids.keys().next().value;
            const r = yield this.managers.appStoriesManager.cantPinDeleteStories(peerId, Array.from(this.selectedMids.get(peerId)));
            this._setCount(this.length());
            this._setCantPin(r.cantPin);
            this._setCantDelete(r.cantDelete);
        });
    }
    toggleSelection(toggleCheckboxes = true, forceSelection = false) {
        const ret = super.toggleSelection(toggleCheckboxes, forceSelection || this.forPicker);
        if (ret && toggleCheckboxes) {
            const elements = Array.from(this.mainContainer.querySelectorAll('.search-super-item'));
            elements.forEach((element) => {
                this.toggleElementCheckbox(element, this.isSelecting);
            });
        }
        return ret;
    }
    getSelectedStoryIds(peerId) {
        const mids = this.selectedMids.get(peerId);
        if (mids === null || mids === void 0 ? void 0 : mids.size) {
            return [...mids];
        }
        return [];
    }
}
