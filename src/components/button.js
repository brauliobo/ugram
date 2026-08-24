import { i18n } from '@lib/langPack';
import Icon from '@components/icon';
import ripple from '@components/ripple';
export default function Button(className, options = {}) {
    const button = document.createElement(options.asLink ? 'a' : (options.asDiv ? 'div' : 'button'));
    button.className = className;
    if (!options.noRipple) {
        if (options.rippleSquare) {
            button.classList.add('rp-square');
        }
        ripple(button);
    }
    if (options.icon) {
        replaceButtonIcon(button, options.icon, false);
    }
    if (options.onlyMobile) {
        button.classList.add('only-handhelds');
    }
    if (options.disabled) {
        button.setAttribute('disabled', 'true');
    }
    if (options.text) {
        button.append(i18n(options.text, options.textArgs));
    }
    return button;
}
export function replaceButtonIcon(element, icon, oldIcon = element.querySelector('.button-icon')) {
    const newIcon = Icon(icon, 'button-icon');
    if (oldIcon)
        oldIcon.replaceWith(newIcon);
    else
        element.append(newIcon);
    return newIcon;
}
