import {mountVueRegion} from '@/vue';
import PopupElement from '@components/popups';
import AboutAdPopup from '@components/popups/AboutAdPopup.vue';

export default function showAboutAdPopup() {
  const popup = new PopupElement('popup-feature-details popup-about-ad', {
    closable: false,
    overlayClosable: true,
    old: true
  });

  const host = document.createElement('div');
  host.style.display = 'contents';
  popup.container.append(host);

  const mounted = mountVueRegion({
    component: AboutAdPopup,
    target: host,
    props: {
      onClose: () => popup.hide()
    }
  });

  popup.addEventListener('closeAfterTimeout', () => {
    mounted.unmount();
  });

  popup.show();
  return () => popup.hide();
}
