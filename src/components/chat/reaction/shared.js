import apiManagerProxy from '@lib/apiManagerProxy';

export const CLASS_NAME = 'reaction';
export const TAG_NAME = CLASS_NAME + '-element';

export var ReactionLayoutType;
(function(ReactionLayoutType) {
  ReactionLayoutType['Inline'] = 'inline';
  ReactionLayoutType['Block'] = 'block';
  ReactionLayoutType['Tag'] = 'tag';
})(ReactionLayoutType || (ReactionLayoutType = {}));

export const REACTIONS_SIZE = {
  [ReactionLayoutType.Inline]: 14,
  [ReactionLayoutType.Block]: 22,
  [ReactionLayoutType.Tag]: 22
};

export const REACTIONS_DISPLAY_COUNTER_AT = {
  [ReactionLayoutType.Inline]: 2,
  [ReactionLayoutType.Block]: 4
};

// tdesktop reaction animation timing constants (ui/effects/reaction_fly_animation.cpp
// & history/view/reactions/history_view_reactions_button.cpp)
export const REACTION_FLY_DURATION = 300;
export const REACTION_ACTIVATE_DURATION = 150;
export const REACTION_MINI_COPIES_COUNT = 7;
export const REACTION_MINI_COPIES_DURATION_MIN = 700;
export const REACTION_MINI_COPIES_DURATION_MAX = 1400;
export const REACTION_MINI_COPIES_SCALE_IN_DURATION = 200;
export const REACTION_MINI_COPIES_SCALE_OUT_DURATION = 200;
export const REACTION_GENERIC_DEFAULT_FPS = 60;

export const GENERIC_EFFECT_SIZE = 100;
export const GENERIC_EFFECT_STICKER_SIZE = 26;
export const FLIGHT_SOURCE_SIZE = 100;

export function computeFlyParabola(from, to, top) {
  const y1 = to - from;
  const y0 = Math.min(0, y1) - top;
  const ratio = y1 ? (y0 / y1) : 0;
  const root = y1 ? Math.sqrt(ratio * (ratio - 1)) : 0;
  const t0 = !y1 ? 0.5 : (y1 > 0 ? (ratio + root) : (ratio - root));
  const a = y1 ? (y1 / (1 - 2 * t0)) : (-4 * y0);
  const b = y1 - a;
  return {a, b};
}

export function isDocCached(doc) {
  if(!doc) {
    return false;
  }
  const cacheContext = apiManagerProxy.getCacheContext(doc);
  return !!(cacheContext.downloaded || cacheContext.url);
}
