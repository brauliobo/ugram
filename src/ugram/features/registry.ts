import type {UgramPolicy, UgramFeature} from './types';
import type {UgramSettings} from '@config/state';
import ghostModeFeature from './ghostMode';

const features: UgramFeature[] = [
  ghostModeFeature
];

export function getUgramPolicy(settings: UgramSettings): UgramPolicy {
  return features.reduce<UgramPolicy>((policy, feature) => {
    const next = feature.getPolicy?.(settings);

    if(!next) {
      return policy;
    }

    return {
      suppressReadReceipts: policy.suppressReadReceipts || next.suppressReadReceipts,
      suppressReadMetrics:  policy.suppressReadMetrics || next.suppressReadMetrics,
      suppressMessageViews: policy.suppressMessageViews || next.suppressMessageViews,
      suppressStoryViews:   policy.suppressStoryViews || next.suppressStoryViews,
      suppressTyping:       policy.suppressTyping || next.suppressTyping,
      suppressOnline:       policy.suppressOnline || next.suppressOnline
    };
  }, {});
}

export default features;
