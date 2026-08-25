import {getMiddleware} from '@helpers/middleware';
import {setRef} from '@components/sharedMedia/dom';

export function MediaTsx(props = {}) {
  const container = document.createElement('div');
  if(props.class) container.className = props.class;
  setRef(props.ref, container);
  if(props.onClick) container.addEventListener('click', props.onClick);
  const middlewareHelper = getMiddleware();
  const middleware = middlewareHelper.get();
  const item = props[props.itemKey];
  if(item !== undefined && item !== null) {
    Promise.resolve(props.loader({...props, item, container, middleware})).then((result) => {
      if(middleware()) props.onResult?.(result);
    });
  }
  container.dispose = () => middlewareHelper.destroy();
  return container;
}
