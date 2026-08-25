import IconLibrary from '@components/iconLibrary/iconLibrary';

export function showIconLibrary() {
  const element = IconLibrary();
  document.body.append(element);
  window.closeIcons = () => {
    element.dispose?.();
    element.remove();
    delete window.closeIcons;
  };
  return element;
}
