import { I18nTsx } from '@helpers/solid/i18n';
import PopupElement, { createPopup } from '../indexTsx';
import { TranslatePopupBodyContent } from './bodyContent';
import styles from './translate.module.scss';
function TranslatePopup(props) {
    // Collected from media-caption clicks (the old `hideWithCallback`); drained
    // after the close animation via `onCloseAfterTimeout`.
    const deferredCloseCallbacks = [];
    return (<PopupElement class={styles.popup} containerClass={styles.container} closable onCloseAfterTimeout={() => {
            deferredCloseCallbacks.splice(0).forEach((cb) => cb());
        }}>
      <PopupElement.Header class={styles.header}>
        <PopupElement.CloseButton />
        <PopupElement.Title>
          <I18nTsx key='Translate'/>
        </PopupElement.Title>
      </PopupElement.Header>
      <PopupElement.Body>
        <TranslatePopupBodyContent options={props.options} deferredCloseCallbacks={deferredCloseCallbacks}/>
      </PopupElement.Body>
    </PopupElement>);
}
export function openTranslatePopup(options, HotReloadGuard) {
    createPopup(() => (<HotReloadGuard>
      <TranslatePopup options={options}/>
    </HotReloadGuard>));
}
