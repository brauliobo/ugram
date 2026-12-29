import rootScope from '@lib/rootScope';
import liteMode from '@helpers/liteMode';
import noop from '@helpers/noop';
import appDownloadManager from '@lib/appDownloadManager';
import BezierEasing from '@vendor/bezierEasing';
import lottieLoader from '@lib/lottie/lottieLoader';
import {
  GENERIC_EFFECT_SIZE,
  GENERIC_EFFECT_STICKER_SIZE,
  REACTION_GENERIC_DEFAULT_FPS,
  isDocCached
} from '@components/chat/reaction/shared';

const defaultBezier = (val) => val;

class TransformationComputator {
  constructor(transformation) {
    this.transformation = transformation;
    this.keyframes = this.transformation.k;
    this.keyframeIndex = 0;
    this.nextKeyframe = this.keyframes[this.keyframeIndex];
  }

  withProgress(point) {
    const pointsPlayed = point - this.keyframe.t;
    let pointsProgress = pointsPlayed / (this.nextKeyframe.t - this.keyframe.t);
    const isArrayBeziers = Array.isArray(this.beziers);
    if(!isArrayBeziers) {
      pointsProgress = this.beziers(pointsProgress);
    }
    return this.keyframe.s.map((value, index) => {
      return value + (this.nextKeyframe.s[index] - value) * (isArrayBeziers ? this.beziers[index](pointsProgress) : pointsProgress);
    });
  }

  computeAtPoint(point) {
    if(!this.nextKeyframe) {
      return;
    }
    if(point >= this.nextKeyframe.t) {
      this.keyframe = this.nextKeyframe;
      this.nextKeyframe = this.keyframes[++this.keyframeIndex];
      if(this.keyframe.o && this.keyframe.i) {
        if(!Array.isArray(this.keyframe.o.x)) {
          this.beziers = BezierEasing(this.keyframe.o.x, this.keyframe.o.y, this.keyframe.i.x, this.keyframe.i.y);
        } else if(new Set(this.keyframe.o.x).size === 1) {
          this.beziers = BezierEasing(this.keyframe.o.x[0], this.keyframe.o.y[0], this.keyframe.i.x[0], this.keyframe.i.y[0]);
        } else {
          this.beziers = this.keyframe.o.x.map((_, index) => {
            return BezierEasing(this.keyframe.o.x[index], this.keyframe.o.y[index], this.keyframe.i.x[index], this.keyframe.i.y[index]);
          });
        }
      } else {
        this.beziers = defaultBezier;
      }
      if(!this.nextKeyframe || point === this.nextKeyframe.t) {
        return this.keyframe.s;
      }
      return this.withProgress(point);
    } else if(this.keyframe) {
      return this.withProgress(point);
    } else {
      return this.nextKeyframe.s;
    }
  }
}

function computeLayerTransformations(layer) {
  const ks = layer.ks;
  const anchor = ks.a;
  const op = layer.op;
  const layerTransformations = new Array(op - 1);
  const opacityComputator = ks.o && new TransformationComputator(ks.o);
  const translationComputator = ks.p && new TransformationComputator(ks.p);
  const scaleComputator = ks.s && new TransformationComputator(ks.s);
  for(let point = 0; point < op; ++point) {
    if(point < layer.ip) {
      continue;
    }
    const prevTransformations = layerTransformations[point - 1] || {};
    const transformations = {};
    const translation = translationComputator.computeAtPoint(point);
    if(translation) {
      transformations.translation = translation;
      if(anchor) {
        transformations.anchor = anchor.k;
      }
    } else {
      transformations.translation = prevTransformations.translation;
      transformations.anchor = prevTransformations.anchor;
    }
    const scale = scaleComputator.computeAtPoint(point);
    transformations.scale = scale || prevTransformations.scale;
    const opacity = opacityComputator.computeAtPoint(point);
    transformations.opacity = opacity || prevTransformations.opacity;
    if(translation || scale || opacity) {
      layerTransformations[point] = transformations;
    }
  }
  return layerTransformations;
}

let reactionGenericPromise;

export function loadReactionGeneric() {
  if(reactionGenericPromise) {
    return reactionGenericPromise;
  }
  const url = lottieLoader.makeAssetUrl('ReactionGeneric');
  const promise = reactionGenericPromise = lottieLoader.loadAnimationDataFromURL(url, 'json').then((animationData) => {
    const placeholderLayers = animationData.layers.filter((layer) => layer.nm.startsWith('placeholder_'));
    const layersPositions = [];
    for(const layer of placeholderLayers) {
      layersPositions.push(computeLayerTransformations(layer));
    }
    return {
      layersPositions,
      ip: animationData.ip || 0,
      op: animationData.op,
      fr: animationData.fr || REACTION_GENERIC_DEFAULT_FPS
    };
  });
  promise.catch(() => {
    if(reactionGenericPromise === promise) {
      reactionGenericPromise = undefined;
    }
  });
  return promise;
}

// Bounded parallel warm-up (tdesktop Strip::loadIcons / preloadAnimationsFor):
// preload reaction around_animation & center_icon in parallel with bounded concurrency
// instead of serializing all 14 strip downloads behind a single 1-by-1 chain.
const WARM_UP_CONCURRENCY = 4;
const warmUpQueue = [];
const warmUpInFlight = new Set();
let warmUpActive = 0;

function pumpWarmUpQueue() {
  while(warmUpActive < WARM_UP_CONCURRENCY && warmUpQueue.length) {
    const doc = warmUpQueue.shift();
    if(isDocCached(doc)) {
      warmUpInFlight.delete(doc.id);
      continue;
    }
    ++warmUpActive;
    Promise.resolve(appDownloadManager.downloadMediaURL({media: doc}))
      .catch(noop)
      .finally(() => {
        --warmUpActive;
        warmUpInFlight.delete(doc.id);
        pumpWarmUpQueue();
      });
  }
}

export function warmUpDownload(doc) {
  if(!doc || warmUpInFlight.has(doc.id) || isDocCached(doc)) {
    return;
  }
  warmUpInFlight.add(doc.id);
  warmUpQueue.push(doc);
  pumpWarmUpQueue();
}

// * warm up the activation effect while the user is aiming at the reaction,
// * so the click fires the native effect instead of the generic fallback
export function warmUpReactionEffect(availableReaction) {
  if(!liteMode.isAvailable('effects_reactions')) {
    return;
  }
  const docs = [
    availableReaction.around_animation,
    availableReaction.center_icon
  ].filter(Boolean);
  docs.forEach(warmUpDownload);
}

// * tab-side cache of the next generic animation to play: keeps the worker
// * round-trip off the critical path of an effect activation
let cachedGenericEffect;

export function getGenericEffect(managers) {
  const cached = cachedGenericEffect;
  const promise = Promise.resolve(managers.appReactionsManager.getRandomGenericAnimation()).then((doc) => {
    return cachedGenericEffect = doc || cached;
  }, () => cached);
  return cached || promise;
}

// * a generic effect prepared in advance: by the time it has to be played its
// * players are already parsed and have their first frame rendered, so the
// * activation starts instantly; once taken, the next one gets prepared
let preparedGenericEffect;
let preparingGenericEffect = false;

function prepareGenericEffect(managers = rootScope.managers) {
  if(preparingGenericEffect || preparedGenericEffect || !liteMode.isAvailable('effects_reactions')) {
    return;
  }
  preparingGenericEffect = true;
  Promise.resolve(getGenericEffect(managers)).then(async(doc) => {
    if(!doc) {
      return;
    }
    const [blob] = await Promise.all([
      appDownloadManager.downloadMedia({media: doc}),
      // * marks the cache context so the doc is considered loaded everywhere
      appDownloadManager.downloadMediaURL({media: doc}).then(noop, noop)
    ]);
    const players = [];
    let cancelled = false;
    const makePlayer = async(width, loop) => {
      const player = await lottieLoader.loadAnimationWorker({
        container: document.createElement('div'),
        animationData: blob,
        autoplay: false,
        loop,
        width,
        height: width,
        name: 'doc' + doc.id,
        skipRatio: 1,
        group: 'none',
        noOffscreen: true
      });
      if(cancelled) {
        player.remove();
        throw new Error('generic reaction effect preparation cancelled');
      }
      players.push(player);
      await lottieLoader.waitForFirstFrame(player);
      if(cancelled || !player.hasRenderedFirstFrame) {
        player.remove();
        throw new Error('generic reaction effect did not render its first frame');
      }
      return player;
    };
    try {
      const around = await makePlayer(GENERIC_EFFECT_SIZE, false);
      preparedGenericEffect = {doc, around};
    } catch(err) {
      cancelled = true;
      players.forEach((player) => player.remove());
      throw err;
    }
  }).catch(noop).finally(() => {
    preparingGenericEffect = false;
  });
}

export function takePreparedGenericEffect(sizes) {
  const prepared = preparedGenericEffect;
  if(!prepared) {
    prepareGenericEffect();
    return;
  }
  if(sizes.genericEffect !== GENERIC_EFFECT_STICKER_SIZE || sizes.genericEffectSize !== GENERIC_EFFECT_SIZE) {
    return;
  }
  preparedGenericEffect = undefined;
  prepareGenericEffect();
  return prepared;
}

export function warmUpGenericEffectAssets(managers = rootScope.managers) {
  if(!liteMode.isAvailable('effects_reactions')) {
    return;
  }
  loadReactionGeneric().catch(noop);
  prepareGenericEffect(managers);
}
