import {mountVueRegion} from '@/vue';
import PopupElement from '@components/popups';
import PopupPremium from '@components/popups/premium';
import StoriesStealthModePopup from '@components/popups/StoriesStealthModePopup.vue';
import tsNow from '@helpers/tsNow';
import rootScope from '@lib/rootScope';
import {useAppConfig} from '@stores/appState';
import usePremium from '@stores/premium';

export default async function showStoriesStealthModePopup(props = {}) {
  const appConfig = useAppConfig();
  const isPremium = usePremium();
  const stealthMode = await rootScope.managers.appStoriesManager.getStealthMode();

  const popup = new PopupElement('popup-feature-details popup-stories-stealth-mode', {
    closable: false,
    overlayClosable: true,
    old: true
  });

  const host = document.createElement('div');
  host.style.display = 'contents';
  popup.container.append(host);

  const mounted = mountVueRegion({
    component: StoriesStealthModePopup,
    target: host,
    props: {
      isPremium: !!isPremium(),
      pastPeriod: appConfig.stories_stealth_past_period,
      futurePeriod: appConfig.stories_stealth_future_period,
      cooldownUntilDate: stealthMode.cooldown_until_date || 0,
      onUnlock: () => {
        PopupPremium.show({feature: 'stories'});
      },
      onActivate: async() => {
        const needToActivate = (stealthMode.active_until_date || 0) <= tsNow(true);
        if(needToActivate) {
          await rootScope.managers.appStoriesManager.activateStealthMode();
        }
        props.onActivate?.();
      },
      onClose: () => popup.hide()
    }
  });

  popup.addEventListener('close', () => {
    props.onClose?.();
  });

  popup.addEventListener('closeAfterTimeout', () => {
    mounted.unmount();
  });

  popup.show();
  return () => popup.hide();
}
