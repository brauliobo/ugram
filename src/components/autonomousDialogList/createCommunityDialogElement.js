import noop from '@helpers/noop';
export default function createCommunityDialogElement(manager, peerId, wrapOptions, options, initialize = true) {
    const loadPromises = [];
    const dialogOptions = Object.assign({ peerId,
        loadPromises, isBatch: true, isMainList: false, controlled: true, meAsSaved: true, wrapOptions }, options);
    const dialogElement = initialize ?
        manager.addListDialog(dialogOptions) :
        manager.addDialogNew(Object.assign(Object.assign({}, dialogOptions), { autonomous: false, withStories: true }));
    if (initialize) {
        void Promise.all(loadPromises).catch(noop);
    }
    dialogElement.dom.listEl.dataset.communityDialog = 'true';
    return dialogElement;
}
