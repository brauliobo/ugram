import Icon from '@components/icon';
import {createSessionAvatarController} from '@components/vueTabs/sessionAvatarController';
import classNames from '@helpers/string/classNames';

export function createSessionAvatarElement({className, middleware, onImageLoad, onSnapshot, peerId, size}) {
  const element = document.createElement('span');
  const controller = createSessionAvatarController({middleware, peerId, size});
  let disposed = false;

  element.className = classNames('avatar', `avatar-${size}`, 'avatar-gradient', className);
  element.style.setProperty('--size', size + 'px');

  const render = (snapshot) => {
    onSnapshot?.(snapshot);
    element.dataset.color = snapshot.color || '';
    element.setAttribute('aria-label', snapshot.label);
    element.replaceChildren();
    if(snapshot.imageUrl && !snapshot.imageError) {
      const image = document.createElement('img');
      image.className = 'avatar-photo';
      image.alt = '';
      image.decoding = 'async';
      image.src = snapshot.imageUrl;
      image.addEventListener('error', controller.imageFailed, {once: true});
      if(onImageLoad)
        image.addEventListener('load', () => onImageLoad(image), {once: true});
      element.append(image);
    }
    else if(snapshot.icon) {
      element.append(Icon(snapshot.icon, 'avatar-icon'));
    }
    else {
      const initials = document.createElement('span');
      initials.className = 'avatar-abbreviation';
      initials.textContent = snapshot.initials;
      element.append(initials);
    }
  };
  const unsubscribe = controller.subscribe(render);
  const destroy = () => {
    if(disposed)
      return;
    disposed = true;
    unsubscribe();
    controller.dispose();
  };
  middleware.onClean(destroy);
  render(controller.getSnapshot());

  return {
    destroy,
    element,
    refresh: () => controller.refresh()
  };
}
