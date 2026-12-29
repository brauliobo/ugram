import IS_IMAGE_BITMAP_SUPPORTED from '@environment/imageBitmapSupport';
import clamp from '@helpers/number/clamp';
import {computeWallClockFrameAdvance} from '@lib/lottie/player/helpers';

export const renderingMethods = {
  dispatchFramePainted(frameNo) {
    this.dispatchEvent('enterFrame', frameNo);
    if(this.pendingComplete && frameNo === (this.direction === 1 ? this.maxFrame : this.minFrame)) {
      this.pendingComplete = false;
      this.dispatchEvent('complete');
    }
  },

  renderFrame2(frame, frameNo) {
    if(this.offscreen === 'emoji' || this.offscreenViaCompositor) {
      // the compositor paints on frame arrival; this event is just for listeners (autoplay, etc.)
      this.renderedFirstFrame = true;
      this.dispatchFramePainted(frameNo);
      return;
    }
    if(this.offscreen) {
      if(!this.renderedFirstFrame) {
        this.renderedFirstFrame = true;
        this.sendQuery('presentFrame', {frameNo}).then(() => {
          if(this.destroyed) {
            return;
          }
          this.dispatchFramePainted(frameNo);
        }).catch((err) => this.fail(err));
      } else {
        this.sendQueryVoid('presentFrame', {frameNo});
        this.dispatchFramePainted(frameNo);
      }
      return;
    }
    let cachedSource;
    try {
      if(frame instanceof Uint8ClampedArray) {
        this.imageData.data.set(frame);
      }
      this.contexts.forEach((context, idx) => {
        cachedSource = this.cache.framesNew.get(frameNo);
        if(!(frame instanceof Uint8ClampedArray)) {
          cachedSource = frame;
        } else if(idx > 0) {
          cachedSource = this.canvas[0];
        }
        if(!cachedSource) {
          const c = document.createElement('canvas');
          c.width = context.canvas.width;
          c.height = context.canvas.height;
          c.getContext('2d').putImageData(this.imageData, 0, 0);
          this.cache.framesNew.set(frameNo, c);
          cachedSource = c;
        }
        if(this.overrideRender && this.renderedFirstFrame) {
          this.overrideRender(cachedSource || this.imageData);
        } else if(cachedSource) {
          context.clearRect(0, 0, cachedSource.width, cachedSource.height);
          context.drawImage(cachedSource, 0, 0);
        } else {
          context.putImageData(this.imageData, 0, 0);
        }
        if(this.color || this.textColor) {
          this.applyColor(context);
        }
        if(!this.renderedFirstFrame) {
          this.renderedFirstFrame = true;
        }
      });
      this.dispatchFramePainted(frameNo);
    } catch(err) {
      console.error('LottiePlayer renderFrame error:', err, this, cachedSource);
      this.autoplay = false;
      this.pause();
      this.fail(err);
    }
  },

  renderFrame(frame, frameNo) {
    const canCacheFrame = this.cachingDelta && (frameNo % this.cachingDelta || !frameNo);
    if(canCacheFrame) {
      if(frame instanceof Uint8ClampedArray && !this.cache.frames.has(frameNo)) {
        this.cache.frames.set(frameNo, new Uint8ClampedArray(frame));
      } else if(IS_IMAGE_BITMAP_SUPPORTED && frame instanceof ImageBitmap && !this.cache.framesNew.has(frameNo)) {
        this.cache.framesNew.set(frameNo, frame);
      }
    }
    if(this.frInterval && this.frThen !== undefined) {
      const now = Date.now(), delta = now - this.frThen;
      if(delta < 0) {
        const timeout = Math.min(-delta, this.frInterval);
        if(this.rafId) {
          clearTimeout(this.rafId);
        }
        const rafId = this.rafId = window.setTimeout(() => {
          this.renderFrame2(frame, frameNo);
          if(this.clearCacheOnRafId === rafId) {
            this.clearCacheOnRafId = undefined;
            this.clearCache();
          }
        }, timeout);
        return;
      }
    }
    this.renderFrame2(frame, frameNo);
  },

  requestFrame(frameNo) {
    if(this.offscreen) {
      this.sendQuery('renderFrame', {frameNo}).then(({frameNo}) => {
        if(this.destroyed) {
          return;
        }
        this.renderFrame(undefined, frameNo);
      }).catch((err) => this.fail(err));
      return;
    }
    const frame = this.cache.frames.get(frameNo);
    const frameNew = this.cache.framesNew.get(frameNo);
    if(frameNew) {
      this.renderFrame(frameNew, frameNo);
    } else if(frame) {
      this.renderFrame(frame, frameNo);
    } else {
      if(this.clamped && !this.clamped.length) { // fix detached
        this.clamped = new Uint8ClampedArray(this.width * this.height * 4);
      }
      this.sendQuery('renderFrame', {frameNo}, this.clamped ? [this.clamped.buffer] : undefined)
        .then(({frame, frameNo}) => {
          if(this.destroyed) {
            return;
          }
          if(this.clamped !== undefined && frame instanceof Uint8ClampedArray) {
            this.clamped = frame;
          }
          this.renderFrame(frame, frameNo);
        }).catch((err) => this.fail(err));
    }
  },

  onLap(lapsCompleted = 1) {
    this.playedTimes += lapsCompleted;
    if(typeof (this.loop) === 'number' && this.playedTimes >= this.loop) {
      this.loop =
        this.autoplay =
          this._loop =
            this._autoplay =
              false;
    }
    if(!this.loop) {
      this.pendingComplete = true;
      this.pause(false);
      this.clearCacheWhenSafe();
      return false;
    }
    return true;
  },

  advanceMainLoop(steps = 1) {
    const {skipDelta, minFrame, maxFrame, direction, loop, playedTimes} = this;
    const {frame, lapsCompleted, ended} = computeWallClockFrameAdvance({
      curFrame: this.curFrame,
      minFrame,
      maxFrame,
      skipDelta,
      direction,
      loop,
      playedTimes,
      steps
    });
    let keepLooping = !ended;
    if(lapsCompleted > 0) {
      keepLooping = this.onLap(lapsCompleted);
    }
    this.requestFrame(this.curFrame = frame);
    return keepLooping;
  },

  mainLoopForwards(steps = 1) {
    return this.advanceMainLoop(steps);
  },

  mainLoopBackwards(steps = 1) {
    return this.advanceMainLoop(steps);
  },

  setMainLoop() {
    clearTimeout(this.rafId);
    this.rafId = undefined;
    this.frInterval = 1000 / this.fps / this.speed * this.skipDelta;
    this.frThen = undefined;
    if(!this.paused && this.canFreeRun()) {
      this.engageFreeRun(); // the worker self-clocks - the frameListener chain stays idle, zero per-frame messages
      return;
    }
    const method = (this.direction === 1 ? this.mainLoopForwards : this.mainLoopBackwards).bind(this);
    this.currentMethod = method;
    if(this.frameListener) {
      const lastResult = this.listenerResults.enterFrame;
      if(lastResult !== undefined) {
        this.frameListener(this.curFrame);
      }
    }
  },

  playPart(options) {
    this.pause();
    const {from, to, callback} = options;
    this.curFrame = from - 1;
    return this.playToFrame({
      frame: to,
      direction: to > from ? 1 : -1,
      callback
    });
  },

  playToFrame(options) {
    this.pause();
    const {frame, speed, callback, direction} = options;
    this.setDirection(direction === undefined ? this.curFrame > frame ? -1 : 1 : direction);
    speed !== undefined && this.setSpeed(speed);
    const bounds = [this.curFrame, frame];
    if(this.direction === -1) {
      bounds.reverse();
    }
    this.loop = false;
    this.setMinMax(bounds[0], bounds[1]);
    if(this.playToFrameOnFrameCallback) {
      this.removeEventListener('enterFrame', this.playToFrameOnFrameCallback);
    }
    if(callback) {
      this.playToFrameOnFrameCallback = (frameNo) => {
        if(frameNo === frame) {
          this.removeEventListener('enterFrame', this.playToFrameOnFrameCallback);
          callback();
        }
      };
      this.addEventListener('enterFrame', this.playToFrameOnFrameCallback);
    }
    this.play();
  },

  async onLoad(frameCount, fps) {
    this.frameCount = frameCount;
    this.fps = fps;
    this.setMinMax();
    if(this.initFrame !== undefined) {
      this.initFrame = clamp(this.initFrame, this.minFrame, this.maxFrame);
    }
    const curFrame = this.resetCurrentFrame();
    // * Handle 30fps stickers if 30fps set
    if(this.fps < 60 && this.skipDelta !== 1) {
      const diff = 60 / fps;
      this.skipDelta = this.skipDelta / diff | 0;
    }
    this.frInterval = 1000 / this.fps / this.speed * this.skipDelta;
    this.frThen = undefined;
    !this.skipFirstFrameRendering && this.requestFrame(curFrame);
    this.dispatchEvent('ready');
    this.addEventListener('enterFrame', () => {
      // append the canvas BEFORE firstFrame so its listeners (e.g. sticker appearance)
      // see it attached and can re-present / retire the thumb without racing the mount
      if(this.canvas[0] && !this.canvas[0].parentNode && this.el?.[0] && !this.overrideRender) {
        this.el.forEach((container, idx) => container.append(this.canvas[idx]));
        this.nudgePresent(); // the pre-append commit can be lost - re-present now that the placeholder is in the DOM
      }
      this.dispatchEvent('firstFrame');
      this.frameListener = () => {
        if(this.paused || this.freeRunning || !this.currentMethod) { // freeRunning: a stale in-flight ack must not re-ignite the chain
          return;
        }
        // deterministic upgrade point: on initial playback setMainLoop always runs while
        // canFreeRun() is still false (first frame not acked, or the onLoad once-handler
        // still registered) - by the second enterFrame both have cleared, so eligible
        // players leave command mode here instead of waiting for a pause/play cycle
        if(this.canFreeRun()) {
          this.engageFreeRun();
          return;
        }
        const time = Date.now();
        let steps = 1;
        if(this.frThen !== undefined && this.frInterval > 0) {
          const lag = time - this.frThen;
          if(lag >= this.frInterval) {
            steps = 1 + Math.floor(lag / this.frInterval);
          }
          this.frThen += steps * this.frInterval;
        } else {
          this.frThen = time + this.frInterval;
        }
        const canContinue = this.currentMethod(steps);
        if(!canContinue && !this.loop && this.autoplay) {
          this.autoplay = false;
        }
      };
      this.addEventListener('enterFrame', this.frameListener);
      // ! fix autoplaying since there will be no animationIntersector for it
      if(this.group === 'none' && this.autoplay) {
        this.play();
      }
    }, {once: true});
  }
};
