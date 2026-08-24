const ghostModeFeature = {
    id: 'ghostMode',
    getPolicy: (settings) => ({
        suppressReadReceipts: settings.ghostMode.hideReadReceipts,
        suppressReadMetrics: settings.ghostMode.hideReadReceipts,
        suppressMessageViews: settings.ghostMode.hideReadReceipts,
        suppressStoryViews: settings.ghostMode.hideStories,
        suppressTyping: settings.ghostMode.hideTyping,
        suppressOnline: settings.ghostMode.hideOnline
    })
};
export default ghostModeFeature;
