var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { InputFieldTsx } from '@components/inputFieldTsx';
import Section from '@components/section';
import { InviteLink } from '@components/sidebarLeft/tabs/inviteLink';
import ListenerSetter from '@helpers/listenerSetter';
import { doubleRaf } from '@helpers/schedulers';
import { I18nTsx } from '@helpers/solid/i18n';
import { subscribeOn } from '@helpers/solid/subscribeOn';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { createEffect, createMemo, createSignal, onCleanup, Show } from 'solid-js';
import PopupElement, { createPopup, usePopupContext } from '../indexTsx';
import styles from './styles.module.scss';
import PollLinkWebPagePreview, { hasRichWebPagePreview } from './webPagePreview';
const PollLinkEditorPopup = (props) => {
    const [url, setUrl] = createSignal(props.initialUrl || '');
    const trimmedUrl = createMemo(() => url().trim());
    const Inner = () => {
        const popupContext = usePopupContext();
        let inputField;
        createEffect(() => {
            if (!popupContext.shown())
                return;
            doubleRaf().then(() => {
                if (inputField.input.isConnected)
                    inputField.input.focus();
            });
        });
        return (<>
        <PopupElement.Header>
          <PopupElement.CloseButton />
          <PopupElement.Title><I18nTsx key='Chat.Poll.AttachLink'/></PopupElement.Title>
        </PopupElement.Header>
        <PopupElement.Body>
          <Section noMarginBottom>
            <InputFieldTsx label='URL' name='url' plainText autocomplete='off' value={url()} onRawInput={setUrl} instanceRef={(value) => {
                inputField = value;
                inputField.input.setAttribute('autocapitalize', 'off');
                inputField.input.spellcheck = false;
            }}/>
          </Section>
        </PopupElement.Body>
        <PopupElement.Footer>
          <PopupElement.FooterButton confirm disabled={!trimmedUrl()} langKey='Done' callback={() => props.onSubmit(trimmedUrl())}/>
        </PopupElement.Footer>
      </>);
    };
    return (<PopupElement show class={styles.popup} containerClass={styles.container} onCloseAfterTimeout={props.onClose}>
      <Inner />
    </PopupElement>);
};
const PollLinkPreviewPopup = (props) => {
    const { appImManager, rootScope } = useHotReloadGuard();
    const [preview, setPreview] = createSignal(props.preview);
    let shouldRestoreTriggerFocus = true;
    const webPage = createMemo(() => {
        var _a;
        const webpage = (_a = preview()) === null || _a === void 0 ? void 0 : _a.webpage;
        return (webpage === null || webpage === void 0 ? void 0 : webpage._) === 'webPage' ? webpage : undefined;
    });
    createEffect(() => {
        var _a;
        const webpage = (_a = preview()) === null || _a === void 0 ? void 0 : _a.webpage;
        if (!webpage || webpage._ === 'webPageNotModified' || !webpage.id)
            return;
        const webpageId = webpage.id;
        let active = true;
        onCleanup(() => {
            active = false;
        });
        const refreshPreview = (...args_1) => __awaiter(void 0, [...args_1], void 0, function* (onlyIfResolved = false) {
            const updatedWebPage = yield rootScope.managers.appWebPagesManager.getCachedWebPage(webpageId);
            if (!active || !updatedWebPage || (onlyIfResolved && updatedWebPage._ === 'webPagePending'))
                return;
            const currentPreview = preview();
            const currentWebPage = currentPreview === null || currentPreview === void 0 ? void 0 : currentPreview.webpage;
            if (!currentPreview || !currentWebPage || currentWebPage._ === 'webPageNotModified' || currentWebPage.id !== webpageId)
                return;
            setPreview(Object.assign(Object.assign({}, currentPreview), { 
                // Cached webpages are updated in place. Clone the outer webpage so a
                // resolved/media update invalidates keyed preview rendering as well.
                webpage: Object.assign({}, updatedWebPage) }));
        });
        if (webpage._ === 'webPagePending')
            void refreshPreview(true);
        subscribeOn(rootScope)('webpage_updated', ({ id }) => {
            if (id !== webpageId)
                return;
            void refreshPreview();
        });
    });
    const openLink = () => {
        shouldRestoreTriggerFocus = false;
        return appImManager.openUrl(props.url, true);
    };
    const Inner = () => {
        const popupContext = usePopupContext();
        const listenerSetter = new ListenerSetter();
        let openButton;
        onCleanup(() => listenerSetter.removeAll());
        createEffect(() => {
            if (!popupContext.shown())
                return;
            doubleRaf().then(() => {
                if (openButton.isConnected)
                    openButton.focus();
            });
        });
        const inviteLink = new InviteLink({
            button: false,
            listenerSetter,
            url: props.url
        });
        inviteLink.container.classList.add(styles.inviteLinkContainer);
        return (<>
        <PopupElement.Header>
          <PopupElement.CloseButton />
          <PopupElement.Title><I18nTsx key='OpenUrlTitle'/></PopupElement.Title>
        </PopupElement.Header>
        <PopupElement.Body class={styles.openLinkBody}>
          {inviteLink.container}
          <Show when={webPage()} keyed>
            {(page) => (<Show when={hasRichWebPagePreview(page)}>
                <PollLinkWebPagePreview class={styles.webPagePreview} media={preview()} message={props.message} onClose={(restoreTriggerFocus = true) => {
                    shouldRestoreTriggerFocus = restoreTriggerFocus;
                    popupContext.hide();
                }}/>
              </Show>)}
          </Show>
        </PopupElement.Body>
        <PopupElement.Footer>
          <PopupElement.FooterButton ref={openButton} confirm langKey='Open' callback={openLink}/>
        </PopupElement.Footer>
      </>);
    };
    return (<PopupElement show old class={styles.popup} containerClass={styles.container} onCloseAfterTimeout={() => {
            var _a;
            if (shouldRestoreTriggerFocus)
                (_a = props.onClose) === null || _a === void 0 ? void 0 : _a.call(props);
        }}>
      <Inner />
    </PopupElement>);
};
export function openPollLinkEditorPopup(props, HotReloadGuard) {
    createPopup(() => <HotReloadGuard><PollLinkEditorPopup {...props}/></HotReloadGuard>);
}
export function openPollLinkPreviewPopup(props, HotReloadGuard) {
    createPopup(() => <HotReloadGuard><PollLinkPreviewPopup {...props}/></HotReloadGuard>);
}
