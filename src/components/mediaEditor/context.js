import { adjustmentsConfig } from '@components/mediaEditor/adjustments';
import { approximateDeepEqual, brushDefaults, textLayerInfoDefaults, traverseObjectDeep } from '@components/mediaEditor/utils';
import exceptKeys from '@helpers/object/exceptKeys';
import throttle from '@helpers/schedulers/throttle';
import { createContext, createEffect, createMemo, createSignal, on, useContext } from 'solid-js';
import { createMutable, modifyMutable, produce } from 'solid-js/store';
export var HistoryItem;
(function (HistoryItem) {
    HistoryItem.RemoveArrayItem = 'SSBiZWxpZXZlIEkgY2FuIGZseSwgSSBiZWxpZXZlIEkgY2FuIHRvdWNoIHRoZSBza3kh'; // Symbol('Remove'); Symbol cannot be structuredClone :(
})(HistoryItem || (HistoryItem = {}));
export var SetVideoTimeFlags;
(function (SetVideoTimeFlags) {
    SetVideoTimeFlags[SetVideoTimeFlags["Redraw"] = 1] = "Redraw";
    SetVideoTimeFlags[SetVideoTimeFlags["UpdateCursor"] = 2] = "UpdateCursor";
    SetVideoTimeFlags[SetVideoTimeFlags["UpdateVideo"] = 4] = "UpdateVideo";
})(SetVideoTimeFlags || (SetVideoTimeFlags = {}));
;
const getDefaultEditingMediaState = () => ({
    scale: 1,
    rotation: 0,
    translation: [0, 0],
    flip: [1, 1],
    currentImageRatio: 0,
    currentVideoTime: 0,
    videoCropStart: 0,
    videoCropLength: 1,
    videoThumbnailPosition: 0,
    videoMuted: false,
    videoQuality: 0,
    adjustments: Object.fromEntries(adjustmentsConfig.map(entry => [entry.key, 0])),
    resizableLayers: [],
    brushDrawnLines: [],
    history: [],
    redoHistory: []
});
const getDefaultMediaEditorState = () => ({
    isReady: false,
    pixelRatio: window.devicePixelRatio,
    renderingPayload: undefined,
    currentTab: 'adjustments',
    cropTabAnimationProgress: 0,
    mediaSize: undefined,
    canvasSize: undefined,
    fixedImageRatioKey: undefined,
    finalTransform: {
        flip: [1, 1],
        rotation: 0,
        scale: 1,
        translation: [0, 0]
    },
    currentTextLayerInfo: structuredClone(textLayerInfoDefaults),
    selectedResizableLayer: undefined,
    stickersLayersInfo: {},
    currentBrush: structuredClone(brushDefaults),
    previewBrushSize: undefined,
    resizeHandlesContainer: undefined,
    isAdjusting: false,
    isMoving: false,
    isPlaying: false
});
const MediaEditorContext = createContext();
export function createContextValue(props) {
    const mediaStateInit = props.editingMediaState ?
        structuredClone(props.editingMediaState) : // Prevent mutable store being synchronized with the passed object reference
        getDefaultEditingMediaState();
    const mediaStateInitClone = structuredClone(mediaStateInit);
    // Video-avatar mode forces audio off, since profile videos have no sound.
    if (props.isVideoAvatarMode) {
        mediaStateInit.videoMuted = true;
    }
    const mediaState = createMutable(mediaStateInit);
    const editorState = createMutable(getDefaultMediaEditorState());
    if (props.initialTab) {
        editorState.currentTab = props.initialTab;
        if (props.initialTab === 'crop') {
            editorState.cropTabAnimationProgress = 1;
        }
    }
    const actions = {
        pushToHistory: (item) => {
            modifyMutable(mediaState, produce(({ history, redoHistory }) => {
                history.push(item);
                redoHistory.length && redoHistory.splice(0, Infinity);
            }));
        },
        updateMediaStateClone: (callback) => {
            callback(mediaStateInitClone);
        },
        redrawBrushes: () => { },
        abortDrawerSlide: () => { },
        resetRotationWheel: () => { },
        setVideoTime: () => { }
    };
    const [hasModifications, setHasModifications] = createSignal(false);
    const keysToExcept = ['history', 'redoHistory', 'currentVideoTime'];
    const throttledUpdateHasModifications = throttle(() => {
        setHasModifications(!approximateDeepEqual(exceptKeys(mediaStateInitClone, keysToExcept), exceptKeys(mediaState, keysToExcept)));
    }, 200, false);
    createEffect(on(() => traverseObjectDeep(exceptKeys(mediaState, keysToExcept)), () => {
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
        canFinish: createMemo(() => props.canFinishWithoutChanges || hasModifications()),
        hasModifications,
        // [0-1] make sure it's different even after reopening the editor, note that there might be some items in history!
        resizableLayersSeed: Math.random()
    };
}
export const useMediaEditorContext = () => useContext(MediaEditorContext);
export default MediaEditorContext;
