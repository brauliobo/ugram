import {createEffect, on, onCleanup} from 'solid-js';
import StackedAvatars from '@components/stackedAvatars';
import {getMiddleware} from '@helpers/middleware';

export function StackedAvatarsTsx(props) {
  const middleware = getMiddleware();
  const stackedAvatars = new StackedAvatars({
    avatarSize: props.avatarSize,
    lazyLoadQueue: props.lazyLoadQueue,
    middleware: middleware.get()
  });

  onCleanup(() => middleware.destroy());
  createEffect(on(() => props.peerIds, peerIds => {
    stackedAvatars.render(peerIds);
  }));

  return stackedAvatars.container;
}
