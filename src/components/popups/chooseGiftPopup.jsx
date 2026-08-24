var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createSignal, Match, Switch } from 'solid-js';
import PopupElement from '.';
import safeAssign from '@helpers/object/safeAssign';
import styles from '@components/popups/chooseGiftPopup.module.scss';
import { createProfileGiftsStore } from '@components/stargifts/profileStore';
import { StarGiftsGrid } from '@components/stargifts/stargiftsGrid';
import Scrollable from '@components/scrollable2';
import { unwrap } from 'solid-js/store';
import { I18nTsx } from '@helpers/solid/i18n';
import { PreloaderTsx } from '@components/putPreloader';
import { Transition } from 'solid-transition-group';
export default class PopupChooseGift extends PopupElement {
    constructor(options) {
        super(styles.popup, {
            overlayClosable: true,
            closable: true,
            title: 'StarGiftChoose',
            body: true,
            buttons: [
                {
                    langKey: 'Confirm',
                    callback: () => {
                        this.dispatchEvent('finish', { selected: this.selected(), deselected: this.deselected() });
                    }
                },
                {
                    langKey: 'Cancel',
                    callback: () => {
                        this.dispatchEvent('finish', null);
                    }
                }
            ]
        });
        this.finished = false;
        this.addEventListener('close', () => {
            if (!this.finished) {
                this.dispatchEvent('finish', null);
            }
        });
        safeAssign(this, options);
        this.construct();
    }
    construct() {
        return __awaiter(this, void 0, void 0, function* () {
            this.appendSolidBody(() => this._construct());
        });
    }
    _construct() {
        const [store, actions] = createProfileGiftsStore({ peerId: this.peerId });
        const [selected, setSelected] = createSignal([]);
        const [deselected, setDeselected] = createSignal([]);
        this.selected = selected;
        this.deselected = deselected;
        actions.loadNext();
        const isGiftSelected = (gift) => {
            var _a;
            if (this.selectedCollectionId && ((_a = gift.saved.collection_id) === null || _a === void 0 ? void 0 : _a.includes(this.selectedCollectionId))) {
                return !deselected().includes(gift);
            }
            return selected().includes(gift);
        };
        let scrollableRef;
        return (<Transition name="fade" mode="outin">
        <Switch>
          <Match when={store.loading && store.items.length === 0}>
            <PreloaderTsx />
          </Match>
          <Match when={store.items.length === 0}>
            <div class={styles.empty}>
              <I18nTsx key="StarGiftCollectionsEmptyOther"/>
            </div>
          </Match>
          <Match when={true}>
            <Scrollable ref={scrollableRef} onScrolledBottom={actions.loadNext}>
              <StarGiftsGrid class={styles.grid} items={unwrap(store.items)} view="profile" autoplay={false} scrollParent={scrollableRef} selected={isGiftSelected} onClick={(clickedItem) => {
                var _a;
                if (this.selectedCollectionId && ((_a = clickedItem.saved.collection_id) === null || _a === void 0 ? void 0 : _a.includes(this.selectedCollectionId))) {
                    const idx = deselected().indexOf(clickedItem);
                    if (idx !== -1) {
                        setDeselected(deselected().filter((it, i) => i !== idx));
                    }
                    else {
                        setDeselected([...deselected(), clickedItem]);
                    }
                }
                else {
                    const idx = selected().indexOf(clickedItem);
                    if (idx !== -1) {
                        setSelected(selected().filter((it, i) => i !== idx));
                    }
                    else {
                        setSelected([...selected(), clickedItem]);
                    }
                }
            }}/>
            </Scrollable>
          </Match>
        </Switch>
      </Transition>);
    }
}
