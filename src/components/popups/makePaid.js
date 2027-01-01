import {VueRegionMode} from '@/vue';
import MakePaidPopup from '@components/popups/MakePaidPopup.vue';
import {VuePopupLifecycle} from '@components/popups/vuePopupLifecycle';
import backend from '@backend';

export default class PopupMakePaid extends VuePopupLifecycle {
  constructor(onSave, editingFrom) {
    super({
      className: 'popup-make-paid',
      closable: true,
      layoutComponent: MakePaidPopup,
      layoutProps: {
        editingFrom,
        max: undefined,
        onSave
      },
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'make-paid-popup'
    });
    void this.initialize(onSave, editingFrom);
  }

  async initialize(onSave, editingFrom) {
    const limits = await backend.session.getLimits();
    if(this.destroyed) return;
    this.setLayoutProps({
      editingFrom,
      max: limits.paidPostStars,
      onSave
    });
    this.show();
  }
}
