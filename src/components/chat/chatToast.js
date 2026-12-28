/*
 * https://github.com/morethanwords/tweb
 * Copyright (C) 2019-2021 Eduard Kuzmenko
 * https://github.com/morethanwords/tweb/blob/master/LICENSE
 */
import {mountVueRegion} from '@/vue';
import SetTransition from '@components/singleTransition';
import appImManager from '@lib/appImManager';
import ChatToast from '@/vue/chat/ChatToast.vue';

let current;
let isListenerSet = false;

export default function showChatToast(options) {
  current?.hide();
  if(!isListenerSet) {
    isListenerSet = true;
    appImManager.addEventListener('peer_changed', () => {
      if(current?.closeOnPeerChange) current.hide();
    });
  }
  options.title?.classList?.add('text-bold');

  const mountTarget = appImManager.chat.container;
  const host = document.createElement('div');
  host.className = 'chat-toast-host';
  host.style.display = 'contents';
  host.dataset.vueMountOwner = 'chat-toast';
  mountTarget.append(host);

  const mountHandle = mountVueRegion({
    component: ChatToast,
    props: {
      animation: options.animation ?? 'slide',
      extraClass: options.class ?? '',
      icon: options.icon ?? '',
      textElement: options.title ?? options.textElement,
      subtitleElement: options.title && options.textElement,
      rightElement: options.rightElement
    },
    target: host
  });

  const tooltipEl = mountHandle.instance.getElement();
  SetTransition({
    element: tooltipEl,
    className: 'is-visible',
    duration: 200,
    useRafs: 2,
    forwards: true
  });

  let closed = false;
  let durationTimer;
  const close = () => {
    if(closed) return;
    closed = true;
    if(durationTimer) {
      clearTimeout(durationTimer);
      durationTimer = undefined;
    }
    SetTransition({
      element: tooltipEl,
      className: 'is-visible',
      duration: 200,
      forwards: false,
      onTransitionEnd: () => {
        mountHandle.unmount();
        host.remove();
        if(current === entry) current = undefined;
        options.onHide?.();
      }
    });
  };

  const entry = current = {
    hide: close,
    closeOnPeerChange: options.closeOnPeerChange ?? true
  };
  if(options.duration) {
    durationTimer = window.setTimeout(close, options.duration);
  }
  return {hide: close};
}
