import {adjustmentsConfig} from '@components/mediaEditor/adjustments';
import {approximateDeepEqual, brushDefaults, textLayerInfoDefaults, traverseObjectDeep} from '@components/mediaEditor/utils';
import {pushMediaStateHistory, updateMediaStateClone} from '@components/mediaEditor/history';
import {
    createDefaultMediaEditorState,
    createEditingMediaState,
    deriveCanFinish,
    getComparableMediaState,
    hasMediaStateModifications
} from '@components/mediaEditor/state';
import throttle from '@helpers/schedulers/throttle';
import {createContext, createEffect, createMemo, createSignal, on, useContext} from 'solid-js';
import {createMutable, modifyMutable, produce} from 'solid-js/store';
export {HistoryItem} from '@components/mediaEditor/history';
export {SetVideoTimeFlags} from '@components/mediaEditor/state';
const MediaEditorContext = createContext();
export function createContextValue(props) {
    const {initialMediaState, mediaState: mediaStateInit} = createEditingMediaState({
        adjustmentsConfig,
        editingMediaState: props.editingMediaState,
        isVideoAvatarMode: props.isVideoAvatarMode
    });
    const mediaState = createMutable(mediaStateInit);
    const editorState = createMutable(createDefaultMediaEditorState({
        brushDefaults,
        devicePixelRatio: window.devicePixelRatio,
        textLayerInfoDefaults
    }));
    if(props.initialTab) {
        editorState.currentTab = props.initialTab;
        if(props.initialTab === 'crop') {
            editorState.cropTabAnimationProgress = 1;
        }
    }
    const actions = {
        pushToHistory: (item) => {
            modifyMutable(mediaState, produce(state => pushMediaStateHistory(state, item)));
        },
        updateMediaStateClone: (callback) => {
            updateMediaStateClone(initialMediaState, callback);
        },
        redrawBrushes: () => { },
        abortDrawerSlide: () => { },
        resetRotationWheel: () => { },
        setVideoTime: () => { }
    };
    const [hasModifications, setHasModifications] = createSignal(false);
    const throttledUpdateHasModifications = throttle(() => {
        setHasModifications(hasMediaStateModifications(initialMediaState, mediaState, approximateDeepEqual));
    }, 200, false);
    createEffect(on(() => traverseObjectDeep(getComparableMediaState(mediaState)), () => {
        throttledUpdateHasModifications();
    }));
    // (window as any).mediaState = mediaState;
    // (window as any).unwrap = unwrap;
    return {
        managers: props.managers,
        mediaSrc: props.mediaSrc,
        mediaType: props.mediaType,
        getMediaBlob: props.getMediaBlob,
        canImageResultInGIF: props.canImageResultInGIF || false,
        isEditingForAvatar: props.isEditingForAvatar || false,
        isEditingForumAvatar: props.isEditingForumAvatar || false,
        isVideoAvatarMode: props.isVideoAvatarMode || false,
        dontCreatePreview: props.dontCreatePreview || false,
        imageType: props.imageType,
        imageQuality: props.imageQuality,
        mediaState,
        editorState,
        actions,
        canFinish: createMemo(() => deriveCanFinish(props.canFinishWithoutChanges, hasModifications())),
        hasModifications,
        // [0-1] make sure it's different even after reopening the editor, note that there might be some items in history!
        resizableLayersSeed: Math.random()
    };
}
export const useMediaEditorContext = () => useContext(MediaEditorContext);
export default MediaEditorContext;
