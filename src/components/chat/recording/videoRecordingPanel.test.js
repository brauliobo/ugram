var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { createVideoRecordingPanel, createVideoRecordingPanelModel } from './videoRecordingPanel';
describe('video recording panel model and controller', () => {
    let panel;
    afterEach(() => {
        panel === null || panel === void 0 ? void 0 : panel.destroy();
        panel = undefined;
        vi.useRealTimers();
    });
    it('keeps imperative state transitions in the Vue model', () => {
        const model = createVideoRecordingPanelModel();
        expect(model.getMode()).toBeUndefined();
        expect(model.getIsPlaying()).toBe(false);
        expect(model.state.progress).toBe(0);
        model.setPlaying(true);
        model.setMode('recording');
        model.setProgress(.5);
        expect(model.getMode()).toBe('recording');
        expect(model.getIsPlaying()).toBe(false);
        expect(model.state.progress).toBe(.5);
        model.setMode('paused');
        model.setPlaying(true);
        model.reset();
        expect(model.getMode()).toBeUndefined();
        expect(model.getIsPlaying()).toBe(false);
        expect(model.state.progress).toBe(0);
    });
    it('reveals on a first frame, keeps stale frames hidden, and releases the owned video after reset', () => __awaiter(void 0, void 0, void 0, function* () {
        vi.useFakeTimers();
        panel = createVideoRecordingPanel();
        panel.previewVideo.play = vi.fn(() => Promise.resolve());
        panel.previewVideo.load = vi.fn();
        Object.defineProperty(panel.previewVideo, 'requestVideoFrameCallback', {
            configurable: true,
            value: undefined
        });
        const firstStream = {};
        panel.startLivePreview(firstStream);
        expect(panel.previewVideo.srcObject).toBe(firstStream);
        expect(panel.getMode()).toBeUndefined();
        panel.previewVideo.dispatchEvent(new Event('loadeddata'));
        yield nextTick();
        expect(panel.getMode()).toBe('recording');
        expect(panel.element.classList).toContain('video-recording-stage--recording');
        panel.setProgress(.5);
        yield nextTick();
        const circle = panel.element.querySelector('.progress-ring__circle');
        expect(Number(circle.style.strokeDashoffset)).toBeCloseTo(2 * Math.PI * 173 / 2, 5);
        panel.setPlaying(true);
        yield nextTick();
        expect(panel.element.classList).toContain('video-recording-stage--playing');
        const secondStream = {};
        panel.startLivePreview(secondStream);
        panel.reset();
        panel.previewVideo.dispatchEvent(new Event('loadeddata'));
        yield nextTick();
        expect(panel.getMode()).toBeUndefined();
        expect(panel.previewVideo.srcObject).toBe(secondStream);
        vi.advanceTimersByTime(249);
        expect(panel.previewVideo.srcObject).toBe(secondStream);
        vi.advanceTimersByTime(1);
        expect(panel.previewVideo.srcObject).toBeNull();
        const thirdStream = {};
        panel.startLivePreview(thirdStream);
        vi.advanceTimersByTime(799);
        expect(panel.getMode()).toBeUndefined();
        vi.advanceTimersByTime(1);
        yield nextTick();
        expect(panel.getMode()).toBe('recording');
    }));
});
