import {mountVueRegion} from '@/vue';
import PopupElement from '@components/popups';
import NoForwardsPopup from '@components/popups/NoForwardsPopup.vue';

export default function showNoForwardsPopup(onConfirm) {
  const popup = new PopupElement('popup-feature-details popup-no-forwards', {
    closable: false,
    overlayClosable: true,
    old: true
  });

  const host = document.createElement('div');
  host.style.display = 'contents';
  popup.container.append(host);

  const mounted = mountVueRegion({
    component: NoForwardsPopup,
    target: host,
    props: {
      onConfirm,
      onClose: () => popup.hide()
    }
  });

  popup.addEventListener('closeAfterTimeout', () => {
    mounted.unmount();
  });

  popup.show();
  return () => popup.hide();
}
