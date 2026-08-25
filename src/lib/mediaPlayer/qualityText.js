import {i18n} from '@lib/langPack';

export function getLangText(key) {
  const value = i18n(key);
  return typeof value === 'string' ? value : value.textContent;
}

export function ButtonMenuItemWithAuxiliaryText(mainText, additionalText) {
  const element = document.createElement('span');
  const auxiliary = document.createElement('span');
  element.append(i18n(mainText), auxiliary);
  element.className = 'btn-menu-item-with-auxiliary-text';
  auxiliary.className = 'btn-menu-item-auxiliary-text';
  auxiliary.textContent = additionalText;
  return element;
}

export function ButtonMenuItemQualityText(height) {
  return ButtonMenuItemWithAuxiliaryText(`Hls.ResolutionHeightName${height}`, `${height}p`);
}
