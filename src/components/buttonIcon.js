import Button from '@components/button';
const ButtonIcon = (className, options = {}) => {
    const splitted = className === null || className === void 0 ? void 0 : className.split(' ');
    const button = Button('btn-icon' + ((splitted === null || splitted === void 0 ? void 0 : splitted.length) > 1 ? ' ' + splitted.slice(1).join(' ') : ''), Object.assign({ icon: (splitted === null || splitted === void 0 ? void 0 : splitted[0]) || undefined }, options));
    return button;
};
export default ButtonIcon;
