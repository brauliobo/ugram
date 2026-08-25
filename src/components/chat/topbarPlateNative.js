import ButtonIcon from '@components/buttonIcon';
import ripple from '@components/ripple';

const BASE = 'pinned-container';

function classNames(...values) {
  return values.filter(Boolean).join(' ');
}

export function createNativeTopbarPlate({modifier, height, onVisibilityChange, render}) {
  const container = document.createElement('div');
  container.className = classNames(BASE, `pinned-${modifier}`, 'hide');
  if(height) {
    container.style.setProperty('--pinned-container-height', `${height}px`);
  }

  let hidden = true;
  let destroyed = false;
  const setHidden = (next) => {
    if(destroyed || hidden === next) return;
    hidden = next;
    container.classList.toggle('hide', hidden);
    onVisibilityChange?.(!hidden);
  };

  const result = render({container, setHidden});
  if(result) container.append(result);

  return {
    container,
    height,
    hidden: () => hidden,
    setHidden,
    isVisible: () => !hidden,
    destroy() {
      destroyed = true;
      container.replaceChildren();
      container.remove();
    }
  };
}

export function createNativeTopbarPlateBody({modifier, class: className, onClick} = {}) {
  const body = document.createElement('div');
  body.className = classNames('pinned-container-wrapper', `pinned-${modifier}-wrapper`, className);
  if(onClick) body.addEventListener('click', onClick);
  return body;
}

export function createNativeTopbarCloseButton({modifier, onClick} = {}) {
  const button = ButtonIcon(classNames('close', `pinned-${modifier}-close`), {noRipple: true});
  button.type = 'button';
  button.setAttribute('aria-label', 'Close');
  if(onClick) button.addEventListener('click', onClick);
  return button;
}

export function createNativeTopbarActionButton({modifier, text, onClick, class: className} = {}) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = classNames('pinned-container-action-button', `pinned-${modifier}-action-button`, 'text-overflow-no-wrap', className);
  button.append(text instanceof Node ? text : document.createTextNode(String(text ?? '')));
  if(onClick) button.addEventListener('click', onClick);
  ripple(button);
  return button;
}
