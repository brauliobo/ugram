import {mountVueRegion} from '@/vue';
import ButtonMenuSurface from '@/vue/components/ButtonMenuSurface.vue';
import CheckboxField from '@components/checkboxField';
import {putPreloader} from '@components/putPreloader';

const mountedMenus = new WeakMap();

export function setButtonMenuItemLoading(options, loading, element = options.element) {
  const iconElement = element?.querySelector('.btn-menu-item-icon:not(.btn-menu-item-icon-right)');
  if(!element || !iconElement) {
    return;
  }
  element.classList.toggle('is-loading', loading);
  const preloader = iconElement.querySelector('.btn-menu-item-preloader');
  if(loading && !preloader) {
    const newPreloader = putPreloader(undefined, true);
    newPreloader.classList.add('btn-menu-item-preloader');
    iconElement.append(newPreloader);
  } else if(!loading) {
    preloader?.remove();
  }
}

export function ButtonMenuItem(options) {
  if(options.element) {
    return [options.separator, options.element].filter(Boolean);
  }

  const host = document.createElement('div');
  mountVueRegion({
    component: ButtonMenuSurface,
    target: host,
    props: {
      buttons: [options]
    }
  });

  const ret = [options.element];
  if(options.separator) {
    ret[options.separatorDown ? 'push' : 'unshift'](options.separator);
  }
  return ret.filter(Boolean);
}

export function ButtonMenuSync({listenerSetter, buttons = [], radioGroups}) {
  const el = document.createElement('div');
  el.classList.add('btn-menu');
  el.setAttribute('role', 'menu');

  if(radioGroups) {
    buttons.forEach((b) => {
      if(!b?.radioGroup) {
        return;
      }
      b.checkboxField ??= new CheckboxField();
    });
  }

  if(listenerSetter) {
    buttons.forEach((b) => {
      if(!b) {
        return;
      }
      (b.options ??= {}).listenerSetter = listenerSetter;
    });
  }

  const handle = mountVueRegion({
    component: ButtonMenuSurface,
    target: el,
    props: {
      buttons,
      radioGroups
    }
  });
  mountedMenus.set(el, handle);

  return el;
}

export default async function ButtonMenu(options) {
  const el = ButtonMenuSync(options);
  await Promise.all((options.buttons || []).map(({loadPromise}) => loadPromise));
  return el;
}
