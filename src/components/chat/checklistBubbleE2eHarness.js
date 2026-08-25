import {mountVueRegion, VueRegionMode} from '@/vue';
import ChecklistBubble from '@/vue/chat/messages/ChecklistBubble.vue';
import {createValueController} from '@components/chat/bubbleStateControllers';
import {getMiddleware} from '@helpers/middleware';

function createMessage(options = {}) {
  return {
    fromId: 7,
    fwd_from: options.forwarded ? {from_id: {user_id: 4}} : undefined,
    media: {
      _: 'messageMediaToDo',
      completions: options.completed ? [{completed_by: {user_id: 7}, id: 1}] : [],
      todo: {
        list: [
          {id: 1, title: {entities: [], text: 'Review native bubble'}},
          {id: 2, title: {entities: [], text: 'Verify responsive layout'}}
        ],
        pFlags: {others_can_complete: true},
        title: {entities: [], text: 'Release checklist'}
      }
    },
    mid: 42
  };
}

function createAvatarController(options) {
  const snapshot = {
    color: 'blue',
    forum: false,
    hasPhoto: false,
    icon: undefined,
    imageError: false,
    imageUrl: undefined,
    initials: options.peerId ? 'A' : '',
    label: 'Alice',
    loading: false,
    monoforum: false,
    subscribed: false,
    videoStartTs: 0,
    videoUrl: undefined
  };
  return {
    dispose() {},
    getSnapshot: () => snapshot,
    imageFailed() {},
    refresh: async() => {},
    subscribe: () => () => {},
    update: async() => {},
    videoFailed() {}
  };
}

export function mountChecklistBubbleE2E() {
  const host = document.createElement('div');
  host.className = 'bubble checklist-e2e-host';
  host.style.cssText = 'box-sizing:border-box;max-width:34rem;padding:12px;width:min(92vw,34rem)';
  document.body.append(host);
  const middlewareHelper = getMiddleware();
  const messageController = createValueController(createMessage());
  const log = [];
  let premium = true;
  const handle = mountVueRegion({
    component: ChecklistBubble,
    props: {
      actions: {
        isPremium: () => premium,
        showPremium: () => log.push('premium'),
        toast: options => log.push(`toast:${options.langPackKey}`),
        updateTodo: options => log.push(`toggle:${options.taskId}:${options.action}`),
        wrapPeerTitle: async() => 'Alice'
      },
      avatarControllerFactory: createAvatarController,
      messageController,
      middleware: middlewareHelper.get(),
      out: false,
      peerId: 99
    },
    target: host,
    mode: VueRegionMode.VAPOR_WITH_VDOM
  });
  const api = {
    complete() {
      messageController.set(createMessage({completed: true}));
    },
    destroy() {
      handle.unmount();
      middlewareHelper.destroy();
      host.remove();
      delete window.__checklistBubbleE2E;
    },
    forward() {
      messageController.set(createMessage({forwarded: true}));
    },
    log,
    setPremium(value) {
      premium = value;
    }
  };
  window.__checklistBubbleE2E = api;
  return api;
}
