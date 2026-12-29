import {readFileSync} from 'fs';
import {resolve} from 'path';

vi.hoisted(() => {
  if(typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
    window.matchMedia = () => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    });
  }
  if(typeof globalThis.ImageData === 'undefined') {
    globalThis.ImageData = class ImageData {
      constructor(width, height) {
        this.width = width;
        this.height = height;
        this.data = new Uint8ClampedArray(width * height * 4);
      }
    };
  }
});

import LottiePlayer, {computeWallClockFrameAdvance} from '@lib/lottie/lottiePlayer';
import {TLottieItem} from '@lib/lottie/tlottie.worker';
import {
  REACTION_ACTIVATE_DURATION,
  REACTION_FLY_DURATION,
  REACTION_MINI_COPIES_COUNT,
  REACTION_MINI_COPIES_DURATION_MAX,
  REACTION_MINI_COPIES_DURATION_MIN,
  REACTION_MINI_COPIES_SCALE_IN_DURATION,
  REACTION_MINI_COPIES_SCALE_OUT_DURATION,
  computeFlyParabola
} from '@components/chat/reaction';
import {
  ChatReactionsMenu,
  REACTION_STRIP_HOVER_SCALE,
  REACTION_STRIP_HOVER_SCALE_DURATION
} from '@components/chat/reactionsMenu';

describe('Reaction animation speed & tdesktop parity', () => {
  describe('tdesktop timing & physics constants', () => {
    test('matches tdesktop strip hover and fly animation constants', () => {
      // history_view_reactions_strip.cpp
      expect(REACTION_STRIP_HOVER_SCALE).toBe(1.24);
      expect(REACTION_STRIP_HOVER_SCALE_DURATION).toBe(200);
      // ui/effects/reaction_fly_animation.cpp & history_view_reactions_button.cpp
      expect(REACTION_FLY_DURATION).toBe(300);
      expect(REACTION_ACTIVATE_DURATION).toBe(150);
      expect(REACTION_MINI_COPIES_COUNT).toBe(7);
      expect(REACTION_MINI_COPIES_DURATION_MIN).toBe(700);
      expect(REACTION_MINI_COPIES_DURATION_MAX).toBe(1400);
      expect(REACTION_MINI_COPIES_SCALE_IN_DURATION).toBe(200);
      expect(REACTION_MINI_COPIES_SCALE_OUT_DURATION).toBe(200);
    });

    test('computeFlyParabola matches tdesktop ComputeFlyParabola endpoints and apex', () => {
      const from = 200;
      const to = 320;
      const top = 32;
      const {a, b} = computeFlyParabola(from, to, top);
      const yAt = (t) => a * t * t + b * t + from;

      expect(yAt(0)).toBeCloseTo(from, 5);
      expect(yAt(1)).toBeCloseTo(to, 5);
      // Vertex of parabola at t = -b / (2a) must hit min(from, to) - top
      const tApex = -b / (2 * a);
      expect(tApex).toBeGreaterThan(0);
      expect(tApex).toBeLessThan(1);
      expect(yAt(tApex)).toBeCloseTo(Math.min(from, to) - top, 5);
    });
  });

  describe('computeWallClockFrameAdvance (tdesktop real-time frame sync)', () => {
    test('steps 1-by-1 and completes cleanly on maxFrame without redundant re-render', () => {
      const mid = computeWallClockFrameAdvance({
        curFrame: 10,
        minFrame: 0,
        maxFrame: 59,
        skipDelta: 1,
        direction: 1,
        loop: false,
        playedTimes: 0,
        steps: 1
      });
      expect(mid).toEqual({frame: 11, lapsCompleted: 0, ended: false});

      const last = computeWallClockFrameAdvance({
        curFrame: 58,
        minFrame: 0,
        maxFrame: 59,
        skipDelta: 1,
        direction: 1,
        loop: false,
        playedTimes: 0,
        steps: 1
      });
      expect(last).toEqual({frame: 59, lapsCompleted: 1, ended: true});
    });

    test('skips intermediate frames when rendering lags behind 60fps wall clock', () => {
      const caughtUp = computeWallClockFrameAdvance({
        curFrame: 5,
        minFrame: 0,
        maxFrame: 59,
        skipDelta: 1,
        direction: 1,
        loop: false,
        playedTimes: 0,
        steps: 4
      });
      expect(caughtUp).toEqual({frame: 9, lapsCompleted: 0, ended: false});
    });

    test('clamps play-once overshoot directly to maxFrame and marks ended', () => {
      const overshot = computeWallClockFrameAdvance({
        curFrame: 50,
        minFrame: 0,
        maxFrame: 59,
        skipDelta: 1,
        direction: 1,
        loop: false,
        playedTimes: 0,
        steps: 20
      });
      expect(overshot).toEqual({frame: 59, lapsCompleted: 1, ended: true});
    });

    test('ends play-once cleanly on maxFrame even when skipDelta > 1', () => {
      const stepped = computeWallClockFrameAdvance({
        curFrame: 56,
        minFrame: 0,
        maxFrame: 59,
        skipDelta: 2,
        direction: 1,
        loop: false,
        playedTimes: 0,
        steps: 1
      });
      expect(stepped).toEqual({frame: 59, lapsCompleted: 1, ended: true});
    });

    test('wraps infinite loops accurately across multi-frame skips', () => {
      const wrapped = computeWallClockFrameAdvance({
        curFrame: 58,
        minFrame: 0,
        maxFrame: 59,
        skipDelta: 1,
        direction: 1,
        loop: true,
        playedTimes: 0,
        steps: 5
      });
      expect(wrapped).toEqual({frame: 3, lapsCompleted: 1, ended: false});
    });

    test('counts numeric loops accurately and parks on maxFrame after final lap', () => {
      const firstWrap = computeWallClockFrameAdvance({
        curFrame: 59,
        minFrame: 0,
        maxFrame: 59,
        skipDelta: 1,
        direction: 1,
        loop: 2,
        playedTimes: 0,
        steps: 1
      });
      expect(firstWrap).toEqual({frame: 0, lapsCompleted: 1, ended: false});

      const finalLap = computeWallClockFrameAdvance({
        curFrame: 58,
        minFrame: 0,
        maxFrame: 59,
        skipDelta: 1,
        direction: 1,
        loop: 2,
        playedTimes: 1,
        steps: 1
      });
      expect(finalLap).toEqual({frame: 59, lapsCompleted: 1, ended: true});
    });

    test('supports backwards playback symmetrically', () => {
      const back = computeWallClockFrameAdvance({
        curFrame: 5,
        minFrame: 0,
        maxFrame: 59,
        skipDelta: 1,
        direction: -1,
        loop: false,
        playedTimes: 0,
        steps: 10
      });
      expect(back).toEqual({frame: 0, lapsCompleted: 1, ended: true});
    });
  });

  describe('LottiePlayer real-time speed & freeRun compatibility', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    const createMockPlayer = (opts = {}) => {
      const container = document.createElement('div');
      const player = new LottiePlayer({
        el: [container],
        options: {
          width: 35,
          height: 35,
          loop: false,
          autoplay: false,
          skipRatio: 1,
          noOffscreen: true,
          group: 'none',
          ...opts
        }
      });
      player.contexts = [{
        canvas: {width: player.width, height: player.height},
        clearRect: vi.fn(),
        drawImage: vi.fn(),
        putImageData: vi.fn()
      }];
      return player;
    };

    test('finishes a 60fps 60-frame reaction in ~1000ms even when each worker frame takes 50ms', async() => {
      vi.useFakeTimers();
      const player = createMockPlayer();
      const renderedFrames = [];
      let completedCount = 0;

      player.sendQuery = vi.fn((method, payload) => {
        if(method === 'renderFrame') {
          return new Promise((resolve) => {
            // Simulate heavy worker contention (50ms/frame = 3x slower than 16.67ms)
            setTimeout(() => {
              resolve({frame: {width: player.width, height: player.height}, frameNo: payload.frameNo});
            }, 50);
          });
        }
        return Promise.resolve();
      });

      player.addEventListener('enterFrame', (frameNo) => {
        renderedFrames.push(frameNo);
      });
      player.addEventListener('complete', () => {
        ++completedCount;
      });

      await player.onLoad(60, 60);
      // Let frame 0 finish rendering
      await vi.advanceTimersByTimeAsync(50);
      expect(renderedFrames).toEqual([0]);

      const startTime = Date.now();
      player.play();

      // Advance 1100ms — old 1-frame-per-tick code would only reach frame ~22 (taking ~3000ms!)
      await vi.advanceTimersByTimeAsync(1100);
      const elapsed = Date.now() - startTime;

      expect(completedCount).toBe(1);
      expect(player.paused).toBe(true);
      expect(renderedFrames[renderedFrames.length - 1]).toBe(59);
      // Skipped intermediate frames instead of playing all 60 frames in 3000ms slow motion
      expect(renderedFrames.length).toBeLessThan(30);
      expect(elapsed).toBeLessThanOrEqual(1150);

      // Restarting clears stale cached complete result and fires complete again
      player.restart();
      await vi.advanceTimersByTimeAsync(1100);
      expect(completedCount).toBe(2);
    });

    test('listening to complete keeps offscreen canFreeRun enabled (unlike enterFrame)', () => {
      const player = createMockPlayer({noOffscreen: true});
      player.offscreen = 'canvas';
      player.renderedFirstFrame = true;
      player.loop = false;

      player.addEventListener('complete', () => {});
      expect(player.canFreeRun()).toBe(true);

      let ended = false;
      player.freeRunning = true;
      player.addEventListener('complete', () => {
        ended = true;
      });
      player.onFreeRunEnded(59);
      expect(ended).toBe(true);
      expect(player.paused).toBe(true);

      // External enterFrame listener still disables freeRun as required
      player.addEventListener('enterFrame', () => {});
      expect(player.canFreeRun()).toBe(false);
    });
  });

  describe('TLottieItem worker free-run wall-clock catch-up', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    test('skips dropped frames in worker freeRun when renderOffscreen takes 50ms per frame', async() => {
      vi.useFakeTimers();
      const item = new TLottieItem(1, 64, 64, '/tlottie.wasm', false);
      const renderedFrames = [];
      item.renderOffscreen = vi.fn((frameNo) => new Promise((resolve) => {
        setTimeout(() => {
          renderedFrames.push(frameNo);
          resolve({frameNo});
        }, 50);
      }));
      item.presentFrame = vi.fn();
      // Keep port undefined so lottieMessagePort doesn't attempt a real postMessage
      item.port = undefined;

      item.playFreeRun({
        curFrame: 0,
        frInterval: 1000 / 60,
        skipDelta: 1,
        direction: 1,
        minFrame: 0,
        maxFrame: 59,
        loop: false
      });

      // Advance 1100ms — must finish on frame 59 within authored ~1000ms duration
      await vi.advanceTimersByTimeAsync(1100);

      expect(item.freeRun).toBeUndefined();
      expect(renderedFrames[renderedFrames.length - 1]).toBe(59);
      expect(renderedFrames.length).toBeLessThan(30);
    });
  });

  describe('ChatReactionsMenu hover & appear-to-select lifecycle (tdesktop Strip parity)', () => {
    test('plays select animation once per hover entry without mousemove restart spam and resets on leave', () => {
      const menu = new ChatReactionsMenu({
        managers: {},
        type: 'horizontal',
        onFinish: () => {},
        getOpenPosition: () => ({})
      });

      const reactionDiv = document.createElement('div');
      reactionDiv.classList.add('btn-menu-reactions-reaction');
      menu.container.append(reactionDiv);

      const completeListeners = [];
      const selectPlayer = {
        paused: true,
        autoplay: false,
        restart: vi.fn(() => {
          selectPlayer.paused = false;
        }),
        addEventListener: vi.fn((name, cb) => {
          if(name === 'complete') {
            completeListeners.push(cb);
          }
        })
      };
      menu.reactionsMap.set(reactionDiv, {
        reaction: {_: 'reactionEmoji', emoticon: '👍'},
        appearDone: true,
        selectAnimated: false,
        select: selectPlayer
      });

      // Hover enter -> adds is-hovered and plays select once
      menu.setHoveredReaction(reactionDiv);
      expect(reactionDiv.classList.contains('is-hovered')).toBe(true);
      expect(selectPlayer.restart).toHaveBeenCalledTimes(1);

      // Select animation completes while mouse is still over the same reaction
      selectPlayer.paused = true;
      completeListeners.splice(0).forEach((cb) => cb());

      // Repeated mousemove over same reaction MUST NOT restart select animation
      menu.setHoveredReaction(reactionDiv);
      expect(selectPlayer.restart).toHaveBeenCalledTimes(1);

      // Leave -> removes is-hovered and resets selectAnimated so re-hover replays
      menu.setHoveredReaction(undefined);
      expect(reactionDiv.classList.contains('is-hovered')).toBe(false);

      menu.setHoveredReaction(reactionDiv);
      expect(selectPlayer.restart).toHaveBeenCalledTimes(2);

      menu.cleanup();
    });
  });

  describe('Source parity & regression checks', () => {
    test('reactions SCSS uses tdesktop 1.24 hover scale with --ds-duration-md under animation-level-2', () => {
      const scss = readFileSync(resolve(process.cwd(), 'src/scss/partials/_reactions.scss'), 'utf8');
      expect(scss).toContain('transform: scale(1.24)');
      expect(scss).toContain('var(--ds-duration-md) ease-in-out');
      expect(scss).toContain('body.animation-level-2');
    });

    test('reaction.js eliminates 1000ms post-complete hang and dummy second generic flight Lottie', () => {
      const source = readFileSync(resolve(process.cwd(), 'src/components/chat/reaction.js'), 'utf8');
      expect(source).not.toContain('setTimeout(removeOnFrame, 1e3)');
      expect(source).not.toContain('prepared.flight');
      expect(source).toContain('requestAnimationFrame(step)');
      expect(source).toContain("iconPlayer.addEventListener('complete'");
    });

    test('reactionsMenu.js enables hover scale, uses complete event, and prevents mousemove restart spam', () => {
      const source = readFileSync(resolve(process.cwd(), 'src/components/chat/reactionsMenu.js'), 'utf8');
      expect(source).not.toContain('CAN_USE_TRANSFORM && false');
      expect(source).toContain("player.addEventListener('complete'");
      expect(source).toContain('this.setHoveredReaction');
      expect(source).toContain('REACTION_STRIP_HOVER_SCALE = 1.24');
    });

    test('bubbles.js hover reaction uses tdesktop 300ms show delay and 120ms toggle duration', () => {
      const source = readFileSync(resolve(process.cwd(), 'src/components/chat/bubbles/interactions.js'), 'utf8');
      expect(source).toContain('kButtonShowDelay = 300ms');
      expect(source).toContain('pause(300)');
      expect(source).toContain('duration: 120');
    });

    test('tlottie.worker.js freeRun advances by wall-clock elapsed intervals', () => {
      const source = readFileSync(resolve(process.cwd(), 'src/lib/lottie/tlottie.worker.js'), 'utf8');
      expect(source).toContain('Math.floor((now - freeRun.frThen) / frInterval)');
      expect(source).toContain('freeRun.frThen += steps * frInterval');
    });
  });
});
