import {mountVueRegion, VueRegionMode} from '@/vue';
import BotConnectionReviewSuggestion from '@components/vueTabs/BotConnectionReviewSuggestion.vue';
import {createChatAutomationConnectionReviewController} from '@components/vueTabs/chatAutomationConnectionReviewModel';
import {botConnectionReviewsSource} from '@stores/chatAutomation';
import {useIsSidebarCollapsed} from '@stores/foldersSidebar';
import rootScope from '@lib/rootScope';
import {toastNew} from '@components/toast';
import backend from '@backend';

export function mountChatAutomationConnectionReview(target) {
  const [collapsed, setCollapsed] = useIsSidebarCollapsed();
  const controller = createChatAutomationConnectionReviewController({
    reviewsSource: botConnectionReviewsSource,
    managers: {
      appBusinessManager: backend.business
    },
    onSuccess: (action) => toastNew({
      langPackKey: action === 'confirm' ?
        'ChatAutomation.ConnectionReview.Confirmed' :
        'ChatAutomation.ConnectionReview.Rejected'
    }),
    onError: () => toastNew({langPackKey: 'Error.AnError'})
  });
  const mount = mountVueRegion({
    component: BotConnectionReviewSuggestion,
    target,
    mode: VueRegionMode.PURE_VAPOR,
    props: {
      collapsed,
      controller,
      expand: () => setCollapsed(false)
    }
  });

  return () => {
    controller.dispose();
    mount.unmount();
  };
}
