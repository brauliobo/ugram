import {describe, expect, it, vi} from 'vitest';
import {createMediaStateHistoryBatch, HistoryItem, moveMediaStateHistory, pushMediaStateHistory, updateMediaStateClone} from './history';
import {
  MEDIA_STATE_TRANSIENT_KEYS,
  SetVideoTimeFlags,
  createDefaultEditingMediaState,
  createDefaultMediaEditorState,
  createEditingMediaState,
  deriveCanFinish,
  getComparableMediaState,
  hasMediaStateModifications
} from './state';

const adjustmentsConfig = [{key: 'brightness'}, {key: 'contrast'}];

describe('framework-neutral media editor state', () => {
  it('creates independent editing defaults with zeroed adjustments', () => {
    const first = createDefaultEditingMediaState(adjustmentsConfig);
    const second = createDefaultEditingMediaState(adjustmentsConfig);

    expect(first).toEqual({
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
      adjustments: {brightness: 0, contrast: 0},
      resizableLayers: [],
      brushDrawnLines: [],
      history: [],
      redoHistory: []
    });
    expect(first.translation).not.toBe(second.translation);
    expect(first.adjustments).not.toBe(second.adjustments);
    expect(first.history).not.toBe(second.history);
  });

  it('creates independent editor defaults without reading browser globals', () => {
    const textDefaults = {alignment: 'left', color: '#fff'};
    const brushDefaults = {brush: 'pen', size: 18};
    const state = createDefaultMediaEditorState({
      brushDefaults,
      devicePixelRatio: 2.5,
      textLayerInfoDefaults: textDefaults
    });

    expect(state).toMatchObject({
      isReady: false,
      pixelRatio: 2.5,
      currentTab: 'adjustments',
      cropTabAnimationProgress: 0,
      finalTransform: {flip: [1, 1], rotation: 0, scale: 1, translation: [0, 0]},
      currentTextLayerInfo: textDefaults,
      currentBrush: brushDefaults,
      stickersLayersInfo: {},
      isAdjusting: false,
      isMoving: false,
      isPlaying: false
    });
    expect(state.currentTextLayerInfo).not.toBe(textDefaults);
    expect(state.currentBrush).not.toBe(brushDefaults);
  });

  it('clones passed editing state before forcing video-avatar audio off', () => {
    const editingMediaState = createDefaultEditingMediaState(adjustmentsConfig);
    const {initialMediaState, mediaState} = createEditingMediaState({
      adjustmentsConfig,
      editingMediaState,
      isVideoAvatarMode: true
    });

    expect(mediaState).not.toBe(editingMediaState);
    expect(initialMediaState).not.toBe(mediaState);
    expect(editingMediaState.videoMuted).toBe(false);
    expect(initialMediaState.videoMuted).toBe(false);
    expect(mediaState.videoMuted).toBe(true);
  });

  it('ignores transient playback and history state when deriving modifications', () => {
    const initial = createDefaultEditingMediaState(adjustmentsConfig);
    const current = structuredClone(initial);
    current.currentVideoTime = 10;
    current.history.push({path: ['rotation']});
    current.redoHistory.push({path: ['scale']});
    const isEqual = vi.fn((left, right) => JSON.stringify(left) === JSON.stringify(right));

    expect(MEDIA_STATE_TRANSIENT_KEYS).toEqual(['history', 'redoHistory', 'currentVideoTime']);
    expect(hasMediaStateModifications(initial, current, isEqual)).toBe(false);
    expect(isEqual).toHaveBeenCalledWith(getComparableMediaState(initial), getComparableMediaState(current));

    current.rotation = 90;
    expect(hasMediaStateModifications(initial, current, isEqual)).toBe(true);
    expect(deriveCanFinish(false, false)).toBe(false);
    expect(deriveCanFinish(false, true)).toBe(true);
    expect(deriveCanFinish(true, false)).toBe(true);
  });
});

describe('framework-neutral media editor history', () => {
  it('preserves the public enum contracts', () => {
    expect(HistoryItem.RemoveArrayItem).toBe('SSBiZWxpZXZlIEkgY2FuIGZseSwgSSBiZWxpZXZlIEkgY2FuIHRvdWNoIHRoZSBza3kh');
    expect(SetVideoTimeFlags).toMatchObject({
      1: 'Redraw',
      2: 'UpdateCursor',
      4: 'UpdateVideo',
      Redraw: 1,
      UpdateCursor: 2,
      UpdateVideo: 4
    });
  });

  it('records one item and clears redo history in place', () => {
    const redoHistory = [{path: ['scale']}];
    const mediaState = {history: [], redoHistory};
    const item = {path: ['rotation'], oldValue: 0, newValue: 90};

    pushMediaStateHistory(mediaState, item);

    expect(mediaState.history).toEqual([item]);
    expect(mediaState.redoHistory).toBe(redoHistory);
    expect(redoHistory).toEqual([]);
  });

  it('updates the initial clone through the existing callback contract', () => {
    const mediaStateClone = {mediaSize: [100, 100]};
    const callback = vi.fn(state => state.mediaSize[0] = 200);

    expect(updateMediaStateClone(mediaStateClone, callback)).toBeUndefined();
    expect(callback).toHaveBeenCalledWith(mediaStateClone);
    expect(mediaStateClone.mediaSize).toEqual([200, 100]);
  });

  it('undoes and redoes grouped transforms as one atomic action', () => {
    const mediaState = {history: [], redoHistory: [], rotation: 90, scale: 2, translation: [4, 8]};
    pushMediaStateHistory(mediaState, createMediaStateHistoryBatch([
      {path: ['rotation'], oldValue: 0, newValue: 90},
      {path: ['scale'], oldValue: 1, newValue: 2},
      {path: ['translation'], oldValue: [0, 0], newValue: [4, 8]}
    ]));

    expect(moveMediaStateHistory(mediaState, 'history', 'redoHistory')).toBe(true);
    expect(mediaState).toMatchObject({rotation: 0, scale: 1, translation: [0, 0]});
    expect(moveMediaStateHistory(mediaState, 'redoHistory', 'history')).toBe(true);
    expect(mediaState).toMatchObject({rotation: 90, scale: 2, translation: [4, 8]});
  });
});
