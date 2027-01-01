import ghostModeFeature from './ghostMode';
const features = [
    ghostModeFeature
];
export function getUgramPolicy(settings) {
    return features.reduce((policy, feature) => {
        var _a;
        const next = (_a = feature.getPolicy) === null || _a === void 0 ? void 0 : _a.call(feature, settings);
        if (!next) {
            return policy;
        }
        return {
            suppressReadReceipts: policy.suppressReadReceipts || next.suppressReadReceipts,
            suppressReadMetrics: policy.suppressReadMetrics || next.suppressReadMetrics,
            suppressMessageViews: policy.suppressMessageViews || next.suppressMessageViews,
            suppressStoryViews: policy.suppressStoryViews || next.suppressStoryViews,
            suppressTyping: policy.suppressTyping || next.suppressTyping,
            suppressOnline: policy.suppressOnline || next.suppressOnline
        };
    }, {});
}
export default features;
