import {reactive} from 'vue';
import {createEffect, createRoot} from 'solid-js';
import {mountVueRegion} from '@/vue';
import UnreadOnlyBar from '@components/sidebarLeft/UnreadOnlyBar.vue';

/**
 * Says over the chat list that it shows only unread chats, and takes it back to every chat. It
 * comes and goes at its full height, with the rows it tells about (`shown`), so the list under it
 * is never seen moving - whoever shows it fades `toElement`
 */
export function renderUnreadOnlyBar(toElement, props) {
  const state = reactive({
    shown: Boolean(typeof props.shown === 'function' ? props.shown() : props.shown)
  });

  const disposeSolid = createRoot((dispose) => {
    if(typeof props.shown === 'function') {
      createEffect(() => {
        state.shown = Boolean(props.shown());
      });
    }
    return dispose;
  });

  const mounted = mountVueRegion({
    component: UnreadOnlyBar,
    target: toElement,
    props: {
      state,
      onShowAll: props.onShowAll
    }
  });

  return () => {
    disposeSolid();
    mounted.unmount();
  };
}
