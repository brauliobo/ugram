import PickUserPopup from '@components/popups/PickUserPopup.vue';
import {createForwardPickerController} from '@components/popups/forwardPickerController';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import rootScope from '@lib/rootScope';
import {VueRegionMode} from '@/vue';
import '@components/popups/forward.scss';

export function showNativeSharingPickerPopup(options = {}) {
  const managers = options.managers || rootScope.managers;
  const {class: containerClass, ref: containerRef, ...containerAttrs} = options.containerProps || {};
  let popup;
  let busy = false;
  const multiSelect = options.multiSelect !== false && options.multiSelect !== 'disabled';
  const picker = createForwardPickerController({
    chatRightsActions: options.chatRightsActions,
    customLoader: options.getMoreCustom ?
      (query, middleware) => options.getMoreCustom(query, middleware) : undefined,
    exceptSelf: options.exceptSelf,
    filterPeerTypeBy: options.filterPeerTypeBy,
    folderId: options.folderId,
    includeArchived: options.includeArchived,
    managers,
    multiSelect,
    onLimitReached: options.limitCallback,
    onSelectionChange: (selected) => options.onSelectionChange?.(selected),
    peerTypes: options.peerType || ['dialogs', 'contacts'],
    selfPeerId: rootScope.myId,
    showRecentLists: options.showRecentLists ?? multiSelect,
    storage: options.storage,
    useTopics: options.useTopics
  });

  function layoutProps() {
    return {
      busy,
      footer: options.footer,
      footerButtonProps: options.footerButtonProps || {},
      pickerController: picker,
      placeholder: options.placeholder,
      showFooter: multiSelect || !!options.footer,
      titleLangKey: options.titleLangKey || 'ShareTo'
    };
  }

  async function finalize(event) {
    if(busy) return false;
    const selected = picker.getSelected();
    if(!selected.length) return false;
    busy = true;
    popup.setLayoutProps(layoutProps());
    try {
      await options.onSelect?.(selected);
    } catch(error) {
      busy = false;
      popup.setLayoutProps(layoutProps());
      throw error;
    }
    busy = false;
    popup.hide();
    return true;
  }

  popup = createVuePopup({
    animateApp: options.animate,
    buttons: [{callback: finalize, id: 'confirm', isDefault: true}],
    className: 'popup-forward',
    closable: true,
    containerAttrs,
    containerClass: [containerClass, options.autoHeight && 'popup-forward-auto-height']
      .filter(Boolean).join(' '),
    containerRef,
    layoutComponent: PickUserPopup,
    layoutProps: layoutProps(),
    mode: VueRegionMode.PURE_VAPOR,
    navigation: options.navigation,
    overlayClosable: options.overlayClosable,
    rtl: options.rtl,
    showAvatar: false,
    testId: options.testId || 'forward-share-popup'
  });
  popup.selector = picker.selector;
  popup.getSelected = () => picker.getSelected();
  popup.finalize = finalize;
  popup.addEventListener('close', () => {
    picker.destroy();
    options.onClose?.();
  });
  popup.addEventListener('closeAfterTimeout', () => options.onCloseAfterTimeout?.());
  popup.show(options.animate !== false);
  void picker.loadMore();
  return popup;
}

export default showNativeSharingPickerPopup;
