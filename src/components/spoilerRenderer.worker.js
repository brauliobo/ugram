import callbackify from '@helpers/callbackify';
import {defaultEasing, unwrapEasing} from '@helpers/easings';
import DotRendererCore from '@components/dotRendererCore';
import {FRAME_INTERVAL} from '@components/spoilerRenderer/shared';
import {drawMediaTarget} from '@components/spoilerRenderer/mediaRenderer';
import {
  drawOverlayTarget,
  getUnwrapProgress,
  isUnwrapSettled
} from '@components/spoilerRenderer/overlayRenderer';

const ctx = self;
const ports = new Set();
const textSims = new Map();
const mediaSims = new Map();

let timerId;

const reportDustError = (err) => {
  const message = String(err?.stack || err);
  ports.forEach((state) => state.port.postMessage({type: 'dust-error', message}));
};

const createSim = (init) => {
  const canvas = new OffscreenCanvas(init.width * init.dpr, init.height * init.dpr);
  const core = new DotRendererCore(canvas, {vertex: init.vertexURL, fragment: init.fragmentURL});
  core.resize(init.width, init.height, init.dpr, init.config);
  core.init();
  return {core, canvas};
};

const isMediaTargetActive = (target) => !target.revealed && (target.playing || !!target.reveal);
const isOverlayTargetActive = (target) =>
  target.playing || target.needsRedraw || (target.unwrap && (!target.unwrap.to || !isUnwrapSettled(target.unwrap)));

const needsFrame = () => {
  for(const state of ports) {
    for(const target of state.mediaTargets.values()) {
      if(isMediaTargetActive(target)) return true;
    }
    for(const target of state.overlayTargets.values()) {
      if(isOverlayTargetActive(target)) return true;
    }
  }
  return false;
};

const frame = () => {
  const textDprsNeeded = new Set();
  ports.forEach((state) => {
    for(const target of state.overlayTargets.values()) {
      if(isOverlayTargetActive(target)) textDprsNeeded.add(target.dpr);
    }
  });
  textDprsNeeded.forEach((dpr) => textSims.get(dpr)?.core.draw());

  const mediaDprsNeeded = new Set();
  ports.forEach((state) => {
    for(const target of state.mediaTargets.values()) {
      if(isMediaTargetActive(target)) {
        mediaDprsNeeded.add(state.mediaDpr);
        break;
      }
    }
  });
  mediaDprsNeeded.forEach((dpr) => mediaSims.get(dpr)?.core.draw());

  ports.forEach((state) => {
    const mediaSim = mediaSims.get(state.mediaDpr);
    if(mediaSim) {
      state.mediaTargets.forEach((target, id) => {
        if(!isMediaTargetActive(target)) return;
        const wasRevealed = target.revealed;
        try {
          drawMediaTarget(mediaSim, target, state.mediaDpr);
        } catch(err) {
          reportDustError(err);
          target.dust = false;
          target.mediaDust = undefined;
          target.mediaAssembly = undefined;
          target.softImage = undefined;
        }

        if(target.reveal && (target.reveal.frames = (target.reveal.frames ?? 0) + 1) === 2) {
          state.port.postMessage({type: 'media-revealing', id});
        }

        if(target.revealed && !wasRevealed) {
          state.port.postMessage({type: 'media-revealed', id});
        }
      });
    }

    state.overlayTargets.forEach((target) => {
      if(!isOverlayTargetActive(target)) return;
      drawOverlayTarget(textSims.get(target.dpr), target, reportDustError);
    });
  });

  timerId = needsFrame() ? ctx.setTimeout(frame, FRAME_INTERVAL) : undefined;
};

const ensureLoop = () => {
  if(timerId !== undefined || !needsFrame()) return;

  const now = Date.now();
  textSims.forEach((sim) => sim.core.lastDrawTime = now);
  mediaSims.forEach((sim) => sim.core.lastDrawTime = now);
  frame();
};

const pruneSims = () => {
  const textDprs = new Set();
  const mediaDprs = new Set();
  ports.forEach((state) => {
    if(state.textDpr !== undefined) textDprs.add(state.textDpr);
    if(state.mediaDpr !== undefined) mediaDprs.add(state.mediaDpr);
    state.overlayTargets.forEach((target) => textDprs.add(target.dpr));
  });

  textSims.forEach(({core}, dpr) => {
    if(!textDprs.has(dpr)) {
      core.destroy();
      textSims.delete(dpr);
    }
  });
  mediaSims.forEach(({core}, dpr) => {
    if(!mediaDprs.has(dpr)) {
      core.destroy();
      mediaSims.delete(dpr);
    }
  });
};

const removePort = (state) => {
  if(!ports.delete(state)) return;
  pruneSims();
};

const handleMessage = (state, message) => {
  switch(message.type) {
    case 'text-init': {
      state.textDpr = message.dpr;
      let sim = textSims.get(message.dpr);
      if(!sim) textSims.set(message.dpr, sim = createSim(message));
      pruneSims();
      callbackify(sim.core.init(), () => state.port.postMessage({type: 'text-inited'}));
      break;
    }

    case 'media-init': {
      state.mediaDpr = message.dpr;
      let sim = mediaSims.get(message.dpr);
      if(!sim) mediaSims.set(message.dpr, sim = createSim(message));
      pruneSims();
      callbackify(sim.core.init(), () => state.port.postMessage({type: 'media-inited'}));
      break;
    }

    case 'media-attach': {
      state.mediaTargets.set(message.id, {
        canvas: message.canvas,
        context: message.canvas.getContext('2d'),
        x: message.x,
        y: message.y,
        color: message.color,
        dust: true
      });
      break;
    }

    case 'media-thumbnail': {
      const target = state.mediaTargets.get(message.id);
      if(target) {
        target.thumbnail?.close();
        target.thumbnail = message.bitmap;
        target.tintedThumbnail = undefined;
      } else {
        message.bitmap.close();
      }
      break;
    }

    case 'media-play': {
      const target = state.mediaTargets.get(message.id);
      if(!target) break;
      target.playing = true;
      ensureLoop();
      break;
    }

    case 'media-pause': {
      const target = state.mediaTargets.get(message.id);
      if(target) target.playing = false;
      break;
    }

    case 'media-reveal': {
      const target = state.mediaTargets.get(message.id);
      if(!target || target.revealed) break;
      target.reveal = {
        coords: message.coords,
        maxDist: message.maxDist,
        duration: message.duration,
        startTime: Date.now()
      };
      ensureLoop();
      break;
    }

    case 'media-image': {
      const target = state.mediaTargets.get(message.id);
      if(target) {
        target.image?.close();
        target.image = message.bitmap;
        target.imagePlacement = message.placement;
        target.mediaAssembly = undefined;
        target.softImage = undefined;
      } else {
        message.bitmap.close();
      }
      break;
    }

    case 'media-detach': {
      state.mediaTargets.get(message.id)?.thumbnail?.close();
      state.mediaTargets.get(message.id)?.image?.close();
      state.mediaTargets.delete(message.id);
      break;
    }

    case 'overlay-attach': {
      const scratch = new OffscreenCanvas(message.canvas.width, message.canvas.height);
      state.overlayTargets.set(message.id, {
        canvas: message.canvas,
        context: message.canvas.getContext('2d'),
        scratch,
        scratchContext: scratch.getContext('2d'),
        dpr: message.dpr,
        dust: true,
        rects: [],
        backgroundColor: 'transparent',
        particleColor: 'white'
      });
      break;
    }

    case 'overlay-update': {
      const target = state.overlayTargets.get(message.id);
      if(!target) break;
      if(target.canvas.width !== message.width || target.canvas.height !== message.height) {
        target.canvas.width = target.scratch.width = message.width;
        target.canvas.height = target.scratch.height = message.height;
      }
      target.rects = message.rects;
      target.backgroundColor = message.backgroundColor;
      target.particleColor = message.particleColor;
      drawOverlayTarget(textSims.get(target.dpr), target, reportDustError);
      ensureLoop();
      break;
    }

    case 'overlay-unwrap': {
      const target = state.overlayTargets.get(message.id);
      if(!target) break;
      target.unwrap = {
        coords: message.coords,
        maxDist: message.maxDist,
        from: 0,
        to: 1,
        duration: message.duration,
        startTime: Date.now(),
        easing: unwrapEasing
      };
      target.assembly = undefined;
      ensureLoop();
      break;
    }

    case 'overlay-wrap': {
      const target = state.overlayTargets.get(message.id);
      if(!target?.unwrap) break;
      target.unwrap = {
        ...target.unwrap,
        from: getUnwrapProgress(target.unwrap),
        to: 0,
        duration: message.duration,
        startTime: Date.now(),
        easing: defaultEasing
      };
      ensureLoop();
      break;
    }

    case 'overlay-glyphs': {
      const target = state.overlayTargets.get(message.id);
      const {bitmap} = message;
      if(target) {
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const glyphContext = canvas.getContext('2d', {willReadFrequently: true});
        glyphContext.drawImage(bitmap, 0, 0);
        const pixels = glyphContext.getImageData(0, 0, bitmap.width, bitmap.height).data;
        const alpha = new Uint8Array(bitmap.width * bitmap.height);
        for(let index = 0; index < alpha.length; ++index) {
          alpha[index] = pixels[index * 4 + 3];
        }
        target.glyphs = {width: bitmap.width, height: bitmap.height, alpha};
        target.assembly = undefined;
      }
      bitmap.close();
      break;
    }

    case 'overlay-reset': {
      const target = state.overlayTargets.get(message.id);
      if(!target) break;
      target.unwrap = undefined;
      target.needsRedraw = true;
      ensureLoop();
      break;
    }

    case 'overlay-clear': {
      const target = state.overlayTargets.get(message.id);
      if(!target) break;
      target.rects = [];
      target.context.clearRect(0, 0, target.canvas.width, target.canvas.height);
      break;
    }

    case 'overlay-play': {
      const target = state.overlayTargets.get(message.id);
      if(!target) break;
      target.playing = true;
      ensureLoop();
      break;
    }

    case 'overlay-pause': {
      const target = state.overlayTargets.get(message.id);
      if(target) target.playing = false;
      break;
    }

    case 'overlay-detach': {
      state.overlayTargets.delete(message.id);
      pruneSims();
      break;
    }

    case 'bye': {
      removePort(state);
      break;
    }
  }
};

const setupPort = (port) => {
  const state = {port, mediaTargets: new Map(), overlayTargets: new Map()};
  ports.add(state);
  port.onmessage = (event) => handleMessage(state, event.data);
  port.addEventListener?.('close', () => removePort(state));
};

if(typeof(DedicatedWorkerGlobalScope) !== 'undefined' && self instanceof DedicatedWorkerGlobalScope) {
  setupPort(ctx);
} else {
  self.onconnect = (event) => setupPort(event.ports[0]);
}
