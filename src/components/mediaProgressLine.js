import { getOverlayRoot } from '@helpers/appWindow';
import createElementFromMarkup from '@helpers/createElementFromMarkup';
import safePlay, {pauseMedia} from '@helpers/dom/safePlay';
import setCurrentTime from '@helpers/dom/setCurrentTime';
import limitSymbols from '@helpers/string/limitSymbols';
import toHHMMSS from '@helpers/string/toHHMMSS';
import appMediaPlaybackController from '@components/appMediaPlaybackController';
import RangeSelector from '@components/rangeSelector';
import { observeResize } from '@components/resizeObserver';
import {
    getEffectiveMediaCurrentTime,
    getEffectiveMediaDuration
} from '@lib/mediaPlayer/parts/codecFallback';
const MIN_VIDEO_TIMESTAMP_SEGMENT_WIDTH = 7; // -2px padding will be 5px
class MediaProgressLine extends RangeSelector {
    constructor(options = {}) {
        super({
            step: 1000 / 60 / 1000,
            min: 0,
            max: 1,
            withTransition: options.withTransition,
            useTransform: options.useTransform
        }, 0);
        this.options = options;
        this.segments = [];
        this.onHover = (e) => {
            if (this.hoverRAF) {
                return;
            }
            if (this.options.onHover) {
                this.rect = this.container.getBoundingClientRect();
                this.options.onHover(this.getValueByEvent({ x: e.pageX, y: e.pageY, event: e }));
            }
            if (!this.filledContainer) {
                return;
            }
            if (this.activeSegmentIdx !== undefined) {
                this.toggleSegment(this.activeSegmentIdx, false);
            }
            const bcr = this.filledContainer.getBoundingClientRect();
            const x = e.clientX - bcr.left;
            const segmentIdx = this.segments.findIndex((segment) => segment.left <= x && x <= segment.right);
            if (segmentIdx >= 0) {
                this.activeSegmentIdx = segmentIdx;
                this.toggleSegment(segmentIdx, true);
            }
            this.updateTimeAndSegment(x, bcr.width);
        };
        this.onPointerOut = () => {
            var _a, _b;
            (_b = (_a = this.options).onPointerOut) === null || _b === void 0 ? void 0 : _b.call(_a);
            if (this.filledContainer) {
                this.toggleSegment(this.activeSegmentIdx, false);
                this.activeSegmentIdx = undefined;
            }
        };
        this.onLoadedData = () => {
            this.setSeekMax();
            this.setTimestampsClipPath();
        };
        this.onEnded = () => {
            this.setProgress();
        };
        this.onPlay = () => {
            const getRafWindow = () => this.container?.ownerDocument?.defaultView || window;
            const r = () => {
                this.setProgress();
                if(this.media.paused) {
                    this.progressRAF = undefined;
                    this.progressRAFWindow = undefined;
                    return;
                }
                const rafWin = getRafWindow();
                this.progressRAFWindow = rafWin;
                this.progressRAF = rafWin.requestAnimationFrame(r);
            };
            if(this.progressRAF) {
                (this.progressRAFWindow || window).cancelAnimationFrame(this.progressRAF);
                this.progressRAF = undefined;
                this.progressRAFWindow = undefined;
            }
            if(this.streamable) {
                this.setLoadProgress();
            }
            // this.lastOnPlayTime = Date.now();
            // this.lastOnPlayCurrentTime = this.media.currentTime;
            r();
            // this.progressRAF = window.requestAnimationFrame(r);
        };
        this.onTimeUpdate = () => {
            if (this.media.paused) {
                this.setProgress();
                if (this.streamable) {
                    this.setLoadProgress();
                }
            }
        };
        this.onProgress = (e) => {
            this.setLoadProgress();
        };
        this.snapScrubValue = (value) => {
            var _a;
            if (!((_a = this.segments) === null || _a === void 0 ? void 0 : _a.length)) {
                return value;
            }
            const totalWidth = this.segments[this.segments.length - 1].right;
            const duration = getEffectiveMediaDuration(this.media);
            const x = duration ? value / duration * totalWidth : 0;
            for (const segment of this.segments) {
                if (segment.left - 2 <= x && x <= segment.left + 3) {
                    return segment.time;
                }
            }
            return value;
        };
    }
    setMedia({ media, streamable, duration }) {
        if (this.media) {
            this.removeListeners();
        }
        if (streamable && !this.filledLoad) {
            this.filledLoad = document.createElement('div');
            this.filledLoad.classList.add('progress-line__filled', 'progress-line__loaded');
            this.container.prepend(this.filledLoad);
            // this.setLoadProgress();
        }
        else if (this.filledLoad) {
            this.filledLoad.classList.toggle('hide', !streamable);
        }
        this.media = media;
        this.streamable = streamable;
        if (!media.paused || getEffectiveMediaCurrentTime(media) > 0) {
            this.onPlay();
        }
        this.setTimestampsClipPath();
        let wasPlaying = false;
        this.setSeekMax(duration);
        this.setListeners();
        this.setHandlers({
            onMouseDown: () => {
                var _a, _b;
                wasPlaying = !this.media.paused;
                wasPlaying && pauseMedia(this.media);
                (_b = (_a = this.options) === null || _a === void 0 ? void 0 : _a.onSeekStart) === null || _b === void 0 ? void 0 : _b.call(_a);
                this.container.classList.add('media-progress-line--seeking');
            },
            onMouseUp: (e) => {
                var _a, _b;
                // cancelEvent(e.event);
                if (this.media._ugramTranscode && this._pendingTranscodeSeek !== undefined) {
                    const targetTime = this._pendingTranscodeSeek;
                    this._pendingTranscodeSeek = undefined;
                    this.media._ugramTranscode.seekTo(targetTime, { autoplay: wasPlaying });
                }
                else {
                    wasPlaying && safePlay(this.media);
                }
                (_b = (_a = this.options) === null || _a === void 0 ? void 0 : _a.onSeekEnd) === null || _b === void 0 ? void 0 : _b.call(_a);
                this.container.classList.remove('media-progress-line--seeking');
            }
        });
    }
    initResizeObserver() {
        var _a;
        (_a = this.unobserveResize) === null || _a === void 0 ? void 0 : _a.call(this);
        this.unobserveResize = observeResize(this.filledContainer, () => {
            this.setTimestampsClipPath();
        });
    }
    toggleSegment(idx, active) {
        var _a;
        const element = (_a = this.clipPathSvg) === null || _a === void 0 ? void 0 : _a.querySelector(`rect:nth-child(${idx + 1})`);
        if (!element) {
            return;
        }
        if (active)
            element.setAttribute('data-active', 'true');
        else
            element.removeAttribute('data-active');
    }
    wrapProgressLinesInContainer() {
        if (this.filledContainer) {
            return;
        }
        this.container.classList.add('media-progress-line');
        this.filledContainer = document.createElement('div');
        this.filledContainer.classList.add('media-progress-line__filled-container');
        const thumb = document.createElement('div');
        thumb.classList.add('media-progress-line__thumb');
        this.currentTimeInfoElement = document.createElement('div');
        this.currentTimeInfoElement.classList.add('media-progress-line__current-time-info');
        this.currentTimeElement = document.createElement('div');
        this.currentTimeInfoElement.classList.add('media-progress-line__current-time');
        this.currentSegmentElement = document.createElement('div');
        this.currentTimeInfoElement.classList.add('media-progress-line__current-segment');
        this.currentTimeInfoElement.append(...[
            this.options.appendToTimeElement,
            this.currentSegmentElement,
            this.currentTimeElement
        ].filter(Boolean));
        this.filledContainer.append(this.filled, this.filledLoad);
        this.container.prepend(this.filledContainer);
        this.container.append(thumb, this.currentTimeInfoElement);
        this.initResizeObserver();
    }
    clearTimeAndSegment() {
        this.currentTimeElement.textContent = '';
        this.currentSegmentElement.textContent = '';
    }
    updateTimeAndSegment(x, width) {
        var _a, _b;
        if (!this.media || !this.currentTimeInfoElement) {
            return;
        }
        if (x < 0 || x > width) {
            this.clearTimeAndSegment();
            return;
        }
        const formattedTime = toHHMMSS(x / width * getEffectiveMediaDuration(this.media) | 0);
        this.currentTimeElement.textContent = formattedTime;
        if (((_a = this.segments) === null || _a === void 0 ? void 0 : _a.length) > 0) {
            const segment = this.segments.find((segment) => segment.left <= x && x <= segment.right);
            const timestamp = (_b = this.options.videoTimestamps) === null || _b === void 0 ? void 0 : _b.find((timestamp) => timestamp.time === segment.time);
            this.currentSegmentElement.textContent = limitSymbols((timestamp === null || timestamp === void 0 ? void 0 : timestamp.text) || '', 24, 27);
        }
        const infoBcr = this.currentTimeInfoElement.getBoundingClientRect();
        const pushFromRight = Math.min(0, width - (x + infoBcr.width / 2));
        const pushFromLeft = Math.max(0, infoBcr.width / 2 - x);
        this.currentTimeInfoElement.style.setProperty('--current-time-info-x', x + pushFromLeft + pushFromRight + 'px');
    }
    setTimestampsClipPath() {
        var _a;
        this.removeClipPathFromDOM();
        this.segments = [];
        if (!((_a = this.options.videoTimestamps) === null || _a === void 0 ? void 0 : _a.length) && !this.options.withTime) {
            return;
        }
        this.wrapProgressLinesInContainer();
        const bcr = this.filledContainer.getBoundingClientRect();
        const totalWidth = bcr.width;
        const segments = this.segments = this.getTimestampSegments(totalWidth);
        if (!(segments === null || segments === void 0 ? void 0 : segments.length)) {
            return;
        }
        const margin = 1;
        const rects = segments.map((segment) => `<rect x="${(segment.left + margin).toFixed(2)}" width="${(segment.right - segment.left - 2 * margin).toFixed(2)}" rx="1" />`); // }"
        this.usedClipPathId = ++MediaProgressLine.svgClipPathIdSeed;
        const svgId = `media-progress-line-clip-path-svg-${MediaProgressLine.svgClipPathIdSeed}`;
        const clipPathId = `media-progress-line-clip-path-${MediaProgressLine.svgClipPathIdSeed}`;
        this.removeClipPathFromDOM();
        this.clipPathSvg = createElementFromMarkup(`
      <svg width="0" height="0" class="media-progress-line-clip-path-svg" id="${svgId}">
        <clipPath id="${clipPathId}">
          ${rects.join('\n')}
        </clipPath>
      </svg>
    `);
        const clipHost = this.container?.ownerDocument?.body || getOverlayRoot();
        clipHost.append(this.clipPathSvg);
        this.filledContainer.style.clipPath = `url(#${clipPathId})`;
    }
    getTimestampSegments(totalWidth) {
        const { videoTimestamps } = this.options;
        if (!(videoTimestamps === null || videoTimestamps === void 0 ? void 0 : videoTimestamps.length) || !this.filledContainer) {
            return [];
        }
        const duration = getEffectiveMediaDuration(this.media);
        if (!duration) {
            return [];
        }
        const timePoints = videoTimestamps.map(({ time }) => time)
            .filter((time) => time >= 0 && time <= duration)
            .sort((a, b) => a - b);
        if (timePoints[0] !== 0)
            timePoints.unshift(0);
        timePoints.push(duration);
        const result = [];
        let prevRight = 0;
        for (let i = 0; i < timePoints.length - 1; i++) {
            const left = Math.max(prevRight, timePoints[i] / duration * totalWidth);
            let right = timePoints[i + 1] / duration * totalWidth;
            if (right <= left) {
                continue;
            }
            right = Math.max(right, left + MIN_VIDEO_TIMESTAMP_SEGMENT_WIDTH);
            prevRight = right;
            if (right + MIN_VIDEO_TIMESTAMP_SEGMENT_WIDTH >= totalWidth)
                right = totalWidth;
            result.push({
                left,
                right,
                time: timePoints[i]
            });
            if (right === totalWidth) {
                break;
            }
        }
        return result;
    }
    removeClipPathFromDOM() {
        var _a;
        (_a = this.clipPathSvg) === null || _a === void 0 ? void 0 : _a.remove();
    }
    scrub(e) {
        let scrubTime = super.scrub(e, this.snapScrubValue);
        const duration = getEffectiveMediaDuration(this.media);
        // avoid `ended` when scrubbing to the end
        if (duration && scrubTime >= duration) {
            scrubTime = duration - 0.1;
        }
        if (this.media._ugramTranscode) {
            if (this.mousedown) {
                this._pendingTranscodeSeek = scrubTime;
            }
            else {
                this.media._ugramTranscode.seekTo(scrubTime);
            }
            return scrubTime;
        }
        setCurrentTime(this.media, scrubTime);
        return scrubTime;
    }
    setLoadProgress() {
        if (appMediaPlaybackController.isSafariBuffering(this.media)) {
            return;
        }
        const buf = this.media.buffered;
        const numRanges = buf.length;
        const currentTime = this.media.currentTime;
        let nearestStart = 0, end = 0;
        for (let i = 0; i < numRanges; ++i) {
            const start = buf.start(i);
            if (currentTime >= start && start >= nearestStart) {
                nearestStart = start;
                end = buf.end(i);
            }
            // console.log('onProgress range:', i, buf.start(i), buf.end(i), this.media);
        }
        // console.log('onProgress correct range:', nearestStart, end, this.media);
        const effectiveEnd = this.media._ugramTranscode
            ? (this.media._ugramTranscode.baseTime || 0) + end
            : end;
        const percents = this.max ? Math.min(1, effectiveEnd / this.max) : 0;
        this.filledLoad.style.width = (percents * 100) + '%';
        // this.filledLoad.style.transform = 'scaleX(' + percents + ')';
    }
    setSeekMax(duration) {
        const realDuration = getEffectiveMediaDuration(this.media);
        if (duration === undefined || realDuration)
            duration = realDuration;
        if (this.max = duration) {
            this.seek.setAttribute('max', '' + this.max);
        }
        else {
            this.media.addEventListener('loadeddata', this.onLoadedData);
        }
    }
    setProgress() {
        var _a, _b;
        if (appMediaPlaybackController.isSafariBuffering(this.media)) {
            return;
        }
        // fix jumping progress on play
        // let currentTime: number;
        // const diff = (Date.now() - this.lastOnPlayTime) / 1000;
        // if(!this.media.paused && this.lastOnPlayTime && diff <= 1) {
        //   currentTime = this.lastOnPlayCurrentTime + diff;
        // } else {
        //   currentTime = this.media.currentTime;
        // }
        const currentTime = getEffectiveMediaCurrentTime(this.media);
        const duration = getEffectiveMediaDuration(this.media);
        (_b = (_a = this.options).onTimeUpdate) === null || _b === void 0 ? void 0 : _b.call(_a, currentTime);
        super.setProgress(currentTime);
        this.container.style.setProperty('--progress', (duration ? currentTime / duration : 0) + '');
    }
    setListeners() {
        super.setListeners();
        this.media.addEventListener('ended', this.onEnded);
        this.media.addEventListener('play', this.onPlay);
        this.media.addEventListener('pause', this.onTimeUpdate);
        this.media.addEventListener('timeupdate', this.onTimeUpdate);
        this.streamable && this.media.addEventListener('progress', this.onProgress);
        if (this.options.onHover || this.options.videoTimestamps || this.options.withTime) {
            this.container.addEventListener('pointermove', this.onHover);
            this.container.addEventListener('pointerout', this.onPointerOut);
        }
    }
    removeListeners() {
        super.removeListeners();
        if (this.media) {
            this.media.removeEventListener('loadeddata', this.onLoadedData);
            this.media.removeEventListener('ended', this.onEnded);
            this.media.removeEventListener('play', this.onPlay);
            this.media.removeEventListener('pause', this.onTimeUpdate);
            this.media.removeEventListener('timeupdate', this.onTimeUpdate);
            this.streamable && this.media.removeEventListener('progress', this.onProgress);
        }
        this.container.removeEventListener('pointermove', this.onHover);
        this.container.removeEventListener('pointerout', this.onPointerOut);
        if(this.progressRAF) {
            (this.progressRAFWindow || window).cancelAnimationFrame(this.progressRAF);
            this.progressRAF = undefined;
            this.progressRAFWindow = undefined;
        }
    }
    cleanup() {
        var _a;
        this.removeClipPathFromDOM();
        this.removeListeners();
        (_a = this.unobserveResize) === null || _a === void 0 ? void 0 : _a.call(this);
        this.segments = [];
    }
}
MediaProgressLine.svgClipPathIdSeed = 0;
export default MediaProgressLine;
