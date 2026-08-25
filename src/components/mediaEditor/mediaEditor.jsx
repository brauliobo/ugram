var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import appNavigationController from '@components/appNavigationController';
import {getOverlayRoot} from '@helpers/appWindow';
import confirmationPopup from '@components/confirmationPopup';
import MainCanvas from '@components/mediaEditor/canvas/mainCanvas';
import MediaEditorContext, {createContextValue} from '@components/mediaEditor/context';
import {createFinalResult} from '@components/mediaEditor/finalRender/createFinalResult';
import {createMediaEditorExportSession} from '@components/mediaEditor/finalRender/exportSession';
import FinishButton from '@components/mediaEditor/finishButton';
import '@components/mediaEditor/mediaEditor.scss';
import Toolbar from '@components/mediaEditor/toolbar';
import {delay} from '@components/mediaEditor/utils';
import overlayCounter from '@helpers/overlayCounter';
import {doubleRaf} from '@helpers/schedulers';
import {withCurrentOwner} from '@helpers/solid/withCurrentOwner';
import {i18n} from '@lib/langPack';
import {createEffect, createSignal, onCleanup, onMount} from 'solid-js';
import {render} from 'solid-js/web';
export function MediaEditor(props) {
    const contextValue = createContextValue(props);
    const {editorState, canFinish} = contextValue;
    let overlay;
    let isOverlayCounterCleaned = false;
    function cleanupOverlayCounter() {
        if(isOverlayCounterCleaned)
            return;
        overlayCounter.isDarkOverlayActive = false;
        isOverlayCounterCleaned = true;
    }
    onMount(() => {
        (() => __awaiter(this, void 0, void 0, function* () {
            overlay.classList.add('media-editor__overlay--hidden');
            yield doubleRaf();
            overlay.focus();
            overlay.classList.remove('media-editor__overlay--hidden');
        }))();
        const navigationItem = {
            type: 'popup',
            onPop: () => handleClose()
        };
        appNavigationController.pushItem(navigationItem);
        overlayCounter.isDarkOverlayActive = true;
        onCleanup(() => {
            cleanupOverlayCounter();
            appNavigationController.removeItem(navigationItem);
        });
    });
    createEffect(() => {
        if(!editorState.imageCanvas)
            return;
        (() => __awaiter(this, void 0, void 0, function* () {
            yield props.onCanvasReady(editorState.imageCanvas);
            editorState.isReady = true;
        }))();
    });
    createEffect(() => {
        if(!editorState.renderingPayload)
            return;
        props.onImageRendered();
    });
    function performClose() {
        return __awaiter(this, arguments, void 0, function* (hasGif = false) {
            overlay.classList.add('media-editor__overlay--hidden');
            yield delay(200);
            props.onClose(hasGif);
        });
    }
    function handleClose(finished = false, hasGif = false) {
        if(finished || !canFinish()) {
            performClose(hasGif);
            return;
        }
        confirmationPopup({
            title: i18n('MediaEditor.DiscardChanges'),
            description: i18n('MediaEditor.DiscardWarning'),
            button: {
                text: i18n('Discard')
            }
        }).then(() => performClose(), () => { });
        return false;
    }
    let isFinishing = false;
    return (<MediaEditorContext.Provider value={contextValue}>
      <div ref={overlay} class="media-editor__overlay night">
        <div class="media-editor__container">
          {(() => {
            // Need to be inside context
            const handleFinish = withCurrentOwner(() => __awaiter(this, void 0, void 0, function* () {
                if(isFinishing)
                    return;
                isFinishing = true;
                const result = yield createFinalResult(createMediaEditorExportSession({
                    canImageResultInGIF: contextValue.canImageResultInGIF,
                    createProgress: () => createSignal(0),
                    dontCreatePreview: contextValue.dontCreatePreview,
                    editorState: contextValue.editorState,
                    getMediaBlob: contextValue.getMediaBlob,
                    hasModifications: contextValue.hasModifications(),
                    imageQuality: contextValue.imageQuality,
                    imageType: contextValue.imageType,
                    isEditingForAvatar: contextValue.isEditingForAvatar,
                    isVideoAvatarMode: contextValue.isVideoAvatarMode,
                    mediaSrc: contextValue.mediaSrc,
                    mediaState: contextValue.mediaState,
                    mediaType: contextValue.mediaType
                }))
                    .finally(() => { isFinishing = false; });
                cleanupOverlayCounter();
                props.onEditFinish(result);
                handleClose(true, result.isVideo);
            }));
            return (<>
                <MainCanvas />
                <Toolbar onClose={handleClose} onFinish={handleFinish}/>
                <FinishButton onClick={handleFinish}/>
              </>);
        })()}
        </div>
      </div>
    </MediaEditorContext.Provider>);
}
export function openMediaEditor(props, HotReloadGuardProvider) {
    const element = document.createElement('div');
    getOverlayRoot().append(element);
    const dispose = render(() => (<HotReloadGuardProvider>
      <MediaEditor {...props} onClose={onClose}/>
    </HotReloadGuardProvider>), element);
    function onClose(hasGif) {
        props.onClose(hasGif);
        dispose();
        element.remove();
    }
}
