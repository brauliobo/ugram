import { I18nTsx } from '@helpers/solid/i18n';
import { createSignal } from 'solid-js';
import PopupElement, { createPopup } from '../indexTsx';
import styles from './aiEditorPopup.module.scss';
import { AiEditorPopupBodyContent } from './bodyContent';
import { AiEditorPopupContext } from './context';
const AiEditorPopup = (props) => {
    const [show, setShow] = createSignal(true);
    const contextValue = Object.assign(Object.assign({}, props), { 
        /** Will get overriden if undefined once the tones are fetched */
        initialTones: props.initialTones, onApply: (...args) => {
            props.onApply(...args);
            setShow(false);
        }, onSend: props.onSend ? (text, options) => {
            props.onSend(text, options);
            setShow(false);
        } : undefined, resultTextSignal: createSignal() });
    return (<PopupElement show={show()} class={styles.popup} containerClass={styles.container}>
      <PopupElement.Header class={styles.header}>
        <PopupElement.CloseButton class={styles.closeButton}/>
        <PopupElement.Title>
          <I18nTsx key='AiEditor.Title'/>
        </PopupElement.Title>
      </PopupElement.Header>
      <PopupElement.Body>
        <AiEditorPopupContext.Provider value={contextValue}>
          <AiEditorPopupBodyContent />
        </AiEditorPopupContext.Provider>
      </PopupElement.Body>
    </PopupElement>);
};
export function openAiEditorPopup(props, HotReloadGuard) {
    createPopup(() => <HotReloadGuard><AiEditorPopup {...props}/></HotReloadGuard>);
}
