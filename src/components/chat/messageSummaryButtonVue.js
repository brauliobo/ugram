import {createApp} from 'vue';
import MessageSummaryButton from '@/vue/chat/messages/MessageSummaryButton.vue';

export default function mountMessageSummaryButton(options) {
  const host = document.createElement('div');
  const app = createApp(MessageSummaryButton, options);
  const component = app.mount(host);
  const element = host.firstElementChild;
  options.middleware.onDestroy(() => app.unmount());
  return {
    element,
    setSparkles(sparkles) {
      component.sparklesHost.append(sparkles);
    }
  };
}
