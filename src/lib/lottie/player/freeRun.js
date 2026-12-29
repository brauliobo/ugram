export const freeRunMethods = {
  hasExternalEnterFrameListeners() {
    const listeners = this.listeners.enterFrame;
    if(!listeners) {
      return false;
    }
    for(const listener of listeners) {
      if(listener.callback !== this.frameListener) {
        return true;
      }
    }
    return false;
  },

  canFreeRun() {
    return !!this.offscreen &&
      !this.freeRunBarred &&
      typeof this.loop === 'boolean' && // boolean loops free-run in the worker (true = wrap, false = stop at the bound); a numeric loop now terminates after its count, so it stays on the UI clock where onLap does the counting
      this.renderedFirstFrame &&
      !this.hasExternalEnterFrameListeners();
  },

  // the worker clock died on an error - downgrade to command mode (fully functional,
  // one void postMessage per frame) and never re-engage this player
  onFreeRunStopped(curFrame, error) {
    if(!this.freeRunning || this.destroyed) {
      return;
    }
    console.error('Lottie free-run stopped, falling back to command mode:', error, this);
    this.freeRunBarred = true;
    this.freeRunning = false;
    this.freeRunEpoch = undefined;
    this._curFrame = curFrame;
    if(!this.paused) {
      this.setMainLoop();
    }
  },

  // the worker clock reached the end of a play-once animation - settle into the same
  // paused, end-of-play state command mode lands in via onLap's !loop branch
  onFreeRunEnded(curFrame) {
    if(!this.freeRunning || this.destroyed) {
      return;
    }
    this.freeRunning = false;
    this.freeRunEpoch = undefined;
    this._curFrame = curFrame;
    ++this.playedTimes;
    this.autoplay = false; // mirror command-mode end-of-play (mainLoop's `!canContinue` branch): a
    // finished play-once must not stay autoplay, or animationIntersector re-plays it on every
    // scroll/visibility tick (paused && autoplay && visible -> safePlay) -> re-engage/end churn
    this.pause(false); // freeRunning already cleared, so downgradeFreeRun no-ops
    this.clearCacheWhenSafe();
    this.dispatchEvent('complete');
  },

  estimateFreeRunFrame() {
    const epoch = this.freeRunEpoch;
    if(!epoch || !this.frInterval) {
      return this._curFrame;
    }
    const ticks = (Date.now() - epoch.time) / this.frInterval | 0;
    const {skipDelta, minFrame, maxFrame} = this;
    if(!(maxFrame >= minFrame) || !(skipDelta > 0)) {
      return epoch.frame;
    }
    // mirror the worker's lap arithmetic exactly (advance by skipDelta, snap to the
    // opposite bound when exceeding) - a plain modulo drifts when skipDelta doesn't
    // divide the range
    const forwards = this.direction === 1;
    const ticksToWrap = Math.floor((forwards ? maxFrame - epoch.frame : epoch.frame - minFrame) / skipDelta) + 1;
    if(ticks < ticksToWrap) {
      return epoch.frame + ticks * skipDelta * this.direction;
    }
    if(!this.loop) { // play-once parks at the far bound; truthy loops (incl. numeric) wrap
      return forwards ? maxFrame : minFrame;
    }
    const lapTicks = Math.floor((maxFrame - minFrame) / skipDelta) + 1;
    const offset = ((ticks - ticksToWrap) % lapTicks) * skipDelta;
    return forwards ? minFrame + offset : maxFrame - offset;
  },

  engageFreeRun() {
    const frame = this._curFrame = this.curFrame; // collapses the estimate when re-engaging
    this.freeRunning = true;
    this.freeRunEpoch = {frame, time: Date.now()};
    this.sendQueryVoid('playFreeRun', {
      curFrame: frame,
      frInterval: this.frInterval,
      skipDelta: this.skipDelta,
      direction: this.direction,
      minFrame: this.minFrame,
      maxFrame: this.maxFrame,
      loop: !!this.loop // only booleans free-run (canFreeRun gate): true (infinite) wraps in the worker, false (play-once) ends at the bound - mirrors command mode's `loop ? min : max`
    });
  },

  downgradeFreeRun() {
    if(!this.freeRunning) {
      return;
    }
    const estimated = this._curFrame = this.estimateFreeRunFrame();
    this.freeRunning = false;
    if(this.destroyed) {
      return; // the destroy query tears the worker clock down
    }
    this.sendQuery('pauseFreeRun').then((result) => {
      if(this.destroyed || this.freeRunning) {
        return;
      }
      if((result === null || result === void 0 ? void 0 : result.curFrame) !== undefined && this._curFrame === estimated) {
        this._curFrame = result.curFrame; // exact reconcile unless something moved the frame meanwhile
      }
      if(!this.paused) {
        this.setMainLoop(); // resume command mode from the reconciled frame
      }
    });
  },

  updateFreeRunParams() {
    this._curFrame = this.estimateFreeRunFrame(); // estimate under the OLD cadence first
    this.frInterval = 1000 / this.fps / this.speed * this.skipDelta;
    this.freeRunEpoch = {frame: this._curFrame, time: Date.now()};
    this.sendQueryVoid('updateFreeRun', {
      frInterval: this.frInterval,
      direction: this.direction,
      minFrame: this.minFrame,
      maxFrame: this.maxFrame
    });
  },

  onPlaybackParamsMutated() {
    if(this.freeRunning && this.loop !== true) {
      this.downgradeFreeRun();
    }
  }
};
