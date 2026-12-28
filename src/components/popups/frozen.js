import {mountVueRegion} from '@/vue';
import PopupElement from '@components/popups';
import FrozenPopup from '@components/popups/FrozenPopup.vue';
import appImManager from '@lib/appImManager';
import {useAppConfig} from '@stores/appState';

const TEST = false;

export default function showFrozenPopup() {
  const appConfig = useAppConfig();
  const url = TEST ? 'https://t.me/telegram' : appConfig.freeze_appeal_url;
  const untilDate = TEST ? Date.now() + 86400e3 : appConfig.freeze_until_date * 1000;
  const username = (url || '').split('/').pop();
  const onAppeal = () => {
    appImManager.openUrl(url);
  };

  const popup = new PopupElement('popup-feature-details popup-frozen', {
    closable: false,
    overlayClosable: true,
    old: true
  });

  const host = document.createElement('div');
  host.style.display = 'contents';
  popup.container.append(host);

  const mounted = mountVueRegion({
    component: FrozenPopup,
    target: host,
    props: {
      username,
      untilDate,
      onAppeal,
      onClose: () => popup.hide()
    }
  });

  popup.addEventListener('closeAfterTimeout', () => {
    mounted.unmount();
  });

  popup.show();
  return () => popup.hide();
}
