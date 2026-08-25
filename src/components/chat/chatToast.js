/*
 * https://github.com/morethanwords/tweb
 * Copyright (C) 2019-2021 Eduard Kuzmenko
 * https://github.com/morethanwords/tweb/blob/master/LICENSE
 */
import classNames from '@helpers/string/classNames';
import appImManager from '@lib/appImManager';
import showTooltip from '@components/tooltip';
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
  options.title?.classList.add('text-bold');
  const {close} = showTooltip({
    element: appImManager.chat.container,
    container: appImManager.chat.container,
    mountOn: appImManager.chat.container,
    relative: true,
    vertical: 'top',
    class: classNames('chat-toast', `chat-toast--${options.animation ?? 'slide'}`, options.class),
    icon: options.icon,
    textElement: options.title ?? options.textElement,
    subtitleElement: options.title && options.textElement,
    rightElement: options.rightElement,
    onClose: () => {
      if(current === entry) current = undefined;
      options.onHide?.();
    }
  });
  const entry = current = {hide: close, closeOnPeerChange: options.closeOnPeerChange ?? true};
  if(options.duration) setTimeout(close, options.duration);
  return {hide: close};
}
